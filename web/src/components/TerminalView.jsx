import { useEffect, useEffectEvent, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import '../terminal.css';

function terminalTheme(host) {
  const styles = getComputedStyle(host);
  const color = (name) => styles.getPropertyValue(name).trim();
  const background = color('--background');
  const primary = color('--primary');
  const muted = color('--muted');
  const dark = styles.colorScheme === 'dark';

  return {
    background,
    foreground: color('--heading'),
    cursor: primary,
    cursorAccent: background,
    selectionBackground: primary + '40',
    scrollbarSliderBackground: muted + '48',
    scrollbarSliderHoverBackground: muted + '7a',
    scrollbarSliderActiveBackground: primary + '8c',
    black: color('--shade-950'),
    white: color('--shade-100'),
    brightBlack: muted,
    brightWhite: color('--shade-50'),
    red: color('--danger'),
    green: dark ? '#4ade80' : '#15803d',
    yellow: dark ? '#fbbf24' : '#854d0e',
    blue: dark ? '#60a5fa' : '#1d4ed8',
    magenta: dark ? '#c084fc' : '#7e22ce',
    cyan: dark ? '#22d3ee' : '#0e7490',
    brightRed: dark ? '#fca5a5' : '#dc2626',
    brightGreen: dark ? '#86efac' : '#166534',
    brightYellow: dark ? '#fde68a' : '#a16207',
    brightBlue: dark ? '#93c5fd' : '#2563eb',
    brightMagenta: dark ? '#d8b4fe' : '#9333ea',
    brightCyan: dark ? '#67e8f9' : '#155e75',
  };
}

const ENDED_LINE = '\r\n\x1b[2m[terminal session ended]\x1b[0m\r\n';
const CONNECTION_LOST_LINE =
  '\r\n\x1b[31mConnection to the terminal server was lost.\x1b[0m \x1b[2mReload to start a new session.\x1b[0m\r\n';

export default function TerminalView({ token, cwd, command, active, onStatus }) {
  const hostRef = useRef(null);
  const terminal = useRef(null);
  const reportStatus = useEffectEvent(onStatus);

  useEffect(() => {
    if (active) terminal.current?.focus();
  }, [active]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    let disposed = false;
    let sessionEnded = false;
    let resizeFrame = 0;

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'bar',
      fontFamily: '"Cascadia Code", "Cascadia Mono", Consolas, "Courier New", monospace',
      fontSize: 14,
      lineHeight: 1.25,
      scrollback: 5000,
      minimumContrastRatio: 4.5,
      theme: terminalTheme(host),
    });
    const themeObserver = new MutationObserver(() => {
      term.options.theme = terminalTheme(host);
    });
    themeObserver.observe(document.documentElement, { attributeFilter: ['class'] });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(host);
    terminal.current = term;
    term.focus();

    const fit = () => {
      if (disposed || !host.clientWidth) return;
      try {
        fitAddon.fit();
      } catch {
        // The host can be detached during layout changes; the next resize retries.
      }
    };

    fit();
    const initialCols = term.cols || 80;
    const initialRows = term.rows || 24;

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const params = new URLSearchParams({
      token,
      cwd,
      cols: String(initialCols),
      rows: String(initialRows),
    });
    const socket = new WebSocket(`${wsProtocol}//${window.location.host}/ws?${params.toString()}`);

    const send = (message) => {
      if (!disposed && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(message));
      }
    };

    const sendResize = () => {
      send({ type: 'resize', cols: term.cols || initialCols, rows: term.rows || initialRows });
    };

    term.onData((data) => send({ type: 'input', data }));
    term.onResize(({ cols, rows }) => send({ type: 'resize', cols, rows }));

    const scheduleFit = () => {
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        fit();
      });
    };

    const resizeObserver = new ResizeObserver(scheduleFit);
    resizeObserver.observe(host);
    scheduleFit();

    socket.addEventListener('open', () => {
      if (disposed) return;
      sendResize();
      if (command) send({ type: 'input', data: command + '\r' });
      reportStatus('Running');
      if (host.clientWidth) term.focus();
    });

    socket.addEventListener('message', (event) => {
      if (disposed) return;

      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!message || typeof message !== 'object') return;

      if (message.type === 'output') {
        if (!sessionEnded && typeof message.data === 'string') term.write(message.data);
      } else if (message.type === 'error') {
        if (sessionEnded) return;
        sessionEnded = true;
        reportStatus('Error');
        const text =
          typeof message.message === 'string' && message.message.trim()
            ? message.message.replace(/[\r\n]+/g, ' ').trim()
            : 'Terminal error.';
        term.write(`\r\n\x1b[31m${text}\x1b[0m\r\n`);
      } else if (message.type === 'exit') {
        if (sessionEnded) return;
        sessionEnded = true;
        reportStatus('Ended');
        term.write(ENDED_LINE);
      }
    });

    socket.addEventListener('close', () => {
      if (disposed || sessionEnded) return;
      sessionEnded = true;
      reportStatus('Offline');
      term.write(CONNECTION_LOST_LINE);
    });

    return () => {
      disposed = true;
      themeObserver.disconnect();
      resizeObserver.disconnect();
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      if (
        socket.readyState === WebSocket.CONNECTING ||
        socket.readyState === WebSocket.OPEN
      ) {
        socket.close();
      }
      terminal.current = null;
      term.dispose();
    };
  }, [token, cwd, command]);

  return (
    <section className="terminal-view" aria-label="Terminal" hidden={!active}>
      <div ref={hostRef} className="terminal-host" />
    </section>
  );
}
