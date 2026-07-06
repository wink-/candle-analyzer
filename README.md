# Candle Analyzer

A small local web app for classifying one completed candle at a time. It defaults to SPY and the previous completed weekly candle, and it intentionally does not fetch option chains or recommend trades.

<!-- PROJECT-DOCS-START -->
## Project Documentation

- Agent/contributor instructions: [AGENTS.md](AGENTS.md)
- Documentation index: [docs/index.md](docs/index.md)
- Architecture: [docs/architecture.md](docs/architecture.md)
- Setup and operations: [docs/setup.md](docs/setup.md)
- Current status: [docs/status.md](docs/status.md)
- Project notes: [docs/notes.md](docs/notes.md)
<!-- PROJECT-DOCS-END -->

## What it does

- Pulls daily OHLCV data from Yahoo Finance through a backend proxy
- Aggregates the previous completed daily, weekly, or monthly candle
- Computes deterministic candle metrics from OHLC
- Classifies the candle as:
  - bullish
  - neutral-bullish
  - neutral
  - neutral-bearish
  - bearish
  - cautionary
- Shows reasons, caution flags, metrics, raw OHLC, and a simple candle chart

## Requirements

- Node.js 24+

## Install

```bash
pnpm install
```

## Run locally

Start both the backend and frontend:

```bash
pnpm dev
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:3001

The frontend proxies `/api/*` to the backend during development.

## Build

```bash
pnpm build
```

## Test

```bash
pnpm test
```

## Smoke test the API directly

With the backend running:

```bash
curl 'http://localhost:3001/api/analyze?symbol=SPY&period=week'
```

## MCP tool server

The repo includes a stdio MCP server for agent-native access:

```bash
pnpm mcp
```

It exposes two read-only tools:

- `analyze_candle` — analyze one symbol, default `SPY`, default period `week`
- `analyze_symbols` — analyze up to 25 caller-supplied symbols

For named groups like "Mag 7", the agent should translate the group into separate ticker symbols and call `analyze_symbols` with that list; the MCP server does not hard-code watchlists or index membership.

All MCP output uses the same deterministic OHLC rules as the web app. It is not investment advice and does not produce trade recommendations.

Hermes config example:

```yaml
mcp_servers:
  candle-analyzer:
    command: node
    args:
      - /absolute/path/to/candle-analyzer/mcp/candle-mcp-server.js
    timeout: 180
    connect_timeout: 60
    sampling:
      enabled: false
```

After changing Hermes MCP config, restart the Hermes process that should use the tools.

## Scripts

- `pnpm dev` — run frontend and backend together
- `pnpm dev:server` — backend only
- `pnpm dev:client` — Vite frontend only
- `pnpm stop` — stop local dev/prod servers on ports 3001 and 5173
- `pnpm start` — production server (serves `dist/` if built)
- `pnpm mcp` — run the stdio MCP server
- `pnpm build` — build the frontend bundle
- `pnpm test` — run the unit tests
- `pnpm check` — run the analysis-focused test file

## Troubleshooting

If `pnpm dev` fails with `EADDRINUSE: address already in use :::3001`, an old backend server is still running on port 3001. Stop local app servers with:

```bash
pnpm stop
```

Then start again:

```bash
pnpm dev
```

## Notes

This app is deliberately candle-only. It does not fetch option chains, compute trade recommendations, or tell you to buy or sell anything.
