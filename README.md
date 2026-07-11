# ChessHarness

Electron chess arena using local Codex app-server. No API key or hosted backend required.

## Requirements

1. Install [Codex CLI](https://developers.openai.com/codex/cli).
2. Authenticate:

```bash
codex login
codex login status
```

ChessHarness checks both steps at startup and before every model move.

## Development

```bash
bun install
bun run dev
```

## Build desktop app

```bash
bun run dist
```

Packaged output appears in `release/`.

## Architecture

- Electron main process spawns `codex app-server --stdio`.
- Renderer communicates through narrow, context-isolated IPC.
- Each move uses an ephemeral Codex thread with read-only sandbox, no approvals, no tools, and JSON-schema output.
