import express from 'express';
import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { listDirectories, pickProjectFolder } from './directories.js';
import { attachTerminal } from './terminal.js';
import { detectClis } from './clis.js';
import { listModels, openCodeSession } from './models.js';
import { answer } from './answer.js';

const isDev = process.argv.includes('--dev');
const HOST = '127.0.0.1';
const port = Number(process.env.PORT) || (isDev ? 3001 : 3000);
const token = randomBytes(32).toString('hex');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(__dirname, '../web/dist');
const indexHtml = path.join(webDist, 'index.html');

if (!isDev && !existsSync(indexHtml)) {
  console.error('Built web app not found. Please run "npm run build" first, then start again.');
  process.exit(1);
}

function tokenMatches(candidate) {
  if (typeof candidate !== 'string') return false;
  const provided = Buffer.from(candidate);
  const expected = Buffer.from(token);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

const app = express();
app.disable('x-powered-by');

app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

app.get('/api/config', async (req, res) => {
  res.json({ token, home: os.homedir(), clis: await detectClis() });
});

app.use('/api', (req, res, next) => {
  if (!tokenMatches(req.get('x-website-cli-token'))) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  next();
});

app.get('/api/models/:cli', async (req, res) => {
  const { cli } = req.params;
  if (!(await detectClis()).includes(cli)) return res.status(404).json({ error: 'CLI unavailable.' });
  try {
    res.json({ models: await listModels(cli) });
  } catch {
    res.status(502).json({ error: 'Cannot load models. Check CLI login and retry.' });
  }
});

app.post('/api/opencode/session', express.json(), async (req, res) => {
  try {
    const { model, effort, cwd } = req.body;
    res.json({ id: await openCodeSession(model, effort, cwd) });
  } catch {
    res.status(502).json({ error: 'Could not start OpenCode with this model.' });
  }
});

app.post('/api/answer', express.json({ limit: '1mb' }), answer);

let pickingFolder = false;
app.post('/api/projects/pick', async (req, res) => {
  if (pickingFolder) return res.status(409).json({ error: 'A folder dialog is already open.' });
  pickingFolder = true;
  try {
    res.json({ path: await pickProjectFolder() });
  } catch {
    res.status(500).json({ error: 'Could not select a project folder. Check Windows folder access and try again.' });
  } finally {
    pickingFolder = false;
  }
});

app.get('/api/directories', async (req, res) => {
  try {
    res.json(await listDirectories(req.query.path));
  } catch (err) {
    res.status(err?.status || 500).json({ error: err?.message || 'Internal server error' });
  }
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

if (!isDev) {
  app.use(express.static(webDist));
  app.use((req, res, next) => {
    const isReserved =
      req.path === '/api' ||
      req.path.startsWith('/api/') ||
      req.path === '/ws' ||
      req.path.startsWith('/ws/');
    if (req.method !== 'GET' || isReserved) {
      next();
      return;
    }
    res.sendFile(indexHtml);
  });
}

const server = createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });

function rejectUpgrade(socket, statusCode, statusText) {
  socket.write(`HTTP/1.1 ${statusCode} ${statusText}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.destroy();
}

server.on('upgrade', (request, socket, head) => {
  let url;
  try {
    url = new URL(request.url ?? '/', `http://${HOST}`);
  } catch {
    rejectUpgrade(socket, 400, 'Bad Request');
    return;
  }

  if (url.pathname !== '/ws') {
    rejectUpgrade(socket, 404, 'Not Found');
    return;
  }

  if (!tokenMatches(url.searchParams.get('token'))) {
    rejectUpgrade(socket, 401, 'Unauthorized');
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request);
  });
});

wss.on('connection', (ws, request) => {
  const params = new URL(request.url ?? '/', `http://${HOST}`).searchParams;
  attachTerminal(ws, {
    cwd: params.get('cwd') ?? '',
    cols: Number(params.get('cols')),
    rows: Number(params.get('rows')),
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${port} is already in use. Stop the other process or set the PORT environment variable.`);
  } else {
    console.error(`Server error: ${err.message}`);
  }
  process.exit(1);
});

server.listen(port, HOST, () => {
  if (isDev) {
    console.log(`Website CLI dev server listening on http://${HOST}:${port}`);
    console.log('Open the app at http://localhost:5173');
  } else {
    console.log(`Website CLI running at http://localhost:${port} (local only)`);
  }
});

let shuttingDown = false;

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const client of wss.clients) {
    client.close(1001, 'Server shutting down');
  }
  wss.close();
  server.close(() => process.exit(0));

  setTimeout(() => {
    for (const client of wss.clients) client.terminate();
    process.exit(0);
  }, 1500).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
