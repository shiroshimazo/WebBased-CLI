# website-cli

A private, local-only web terminal. Choose a project folder in the browser and a real PowerShell shell runs locally inside it.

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
- Choose a folder to start a shell there; the terminal is a real PowerShell session on your machine.
- `Ctrl+C` in the terminal is sent to the shell, just like a normal console.
- **Change folder** ends the current session and starts a new one in the folder you pick.
