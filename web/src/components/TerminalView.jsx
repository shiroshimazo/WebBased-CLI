import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import '../terminal.css';

const TERMINAL_THEME = {
  background: '#0b0f14',
  foreground: '#e6edf3',
  cursor: '#4ade80',
  cursorAccent: '#0b0f14',
  selectionBackground: 'rgba(74, 222, 128, 0.25)',
  scrollbarSliderBackground: 'rgba(139, 152, 169, 0.28)',
  scrollbarSliderHoverBackground: 'rgba(139, 152, 169, 0.48)',
  scrollbarSliderActiveBackground: 'rgba(74, 222, 128, 0.55)',
  black: '#0b0f14',
  red: '#f87171',
  green: '#4ade80',
  yellow: '#fbbf24',
  blue: '#60a5fa',
  magenta: '#c084fc',
  cyan: '#22d3ee',
  white: '#e6edf3',
  brightBlack: '#627184',
  brightRed: '#fca5a5',
  brightGreen: '#86efac',
  brightYellow: '#fde68a',
  brightBlue: '#93c5fd',
  brightMagenta: '#d8b4fe',
  brightCyan: '#67e8f9',
  brightWhite: '#ffffff',
};

const ENDED_LINE = '\r\n\x1b[2m[terminal session ended]\x1b[0m\r\n';
const CONNECTION_LOST_LINE =
  '\r\n\x1b[31mConnection to the terminal server was lost.\x1b[0m \x1b[2mReload or choose the folder again.\x1b[0m\r\n';

export default function TerminalView({ token, cwd }) {
  const hostRef = useRef(null);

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
      theme: TERMINAL_THEME,
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(host);
    term.focus();

    const fit = () => {
      if (disposed) return;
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
      term.focus();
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
        const text =
          typeof message.message === 'string' && message.message.trim()
            ? message.message.replace(/[\r\n]+/g, ' ').trim()
            : 'Terminal error.';
        term.write(`\r\n\x1b[31m${text}\x1b[0m\r\n`);
      } else if (message.type === 'exit') {
        if (sessionEnded) return;
        sessionEnded = true;
        term.write(ENDED_LINE);
      }
    });

    socket.addEventListener('close', () => {
      if (disposed || sessionEnded) return;
      sessionEnded = true;
      term.write(CONNECTION_LOST_LINE);
    });

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      if (
        socket.readyState === WebSocket.CONNECTING ||
        socket.readyState === WebSocket.OPEN
      ) {
        socket.close();
      }
      term.dispose();
    };
  }, [token, cwd]);

  return (
    <section className="terminal-view" aria-label="Terminal">
      <div ref={hostRef} className="terminal-host" />
    </section>
  );
}
