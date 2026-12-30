# website-cli

A private, local-only web terminal. Opening the site starts a PowerShell session in your home folder.

## Requirements

- Windows with PowerShell
- Node.js 20.19 or newer

## Development

```bash
npm install
npm run dev
```

Open http://localhost:5173.

## Production (local)

```bash
npm run build
npm start
```

Open http://localhost:3000.

## Notes

- The server only listens on `127.0.0.1` and is never exposed to your network.
- Use `cd` to change folders in the current session.
- `Ctrl+C` in the terminal is sent to the shell, just like a normal console.
- Reloading the page starts a new session in your home folder.
