---
type: Setup
title: Quick Start
description: How to install, run, test, build, and smoke-test Candle Analyzer locally.
tags: [setup, node, pnpm]
timestamp: 2026-07-07T00:00:00Z
---

# Quick Start

## Requirements

- Node.js 24+
- pnpm 11.1.2 or compatible

## Install

```bash
pnpm install
```

## Development

Run backend and frontend together:

```bash
pnpm dev
```

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:3001`

Run separately:

```bash
pnpm dev:server
pnpm dev:client
```

## Test

```bash
pnpm test
```

Analysis-only test subset:

```bash
pnpm check
```

## Build

```bash
pnpm build
```

## Lightweight Validation

Without installing dependencies, use syntax and whitespace checks that rely on available local tools:

```bash
git diff --check
node --check server/app.js
node --check server/index.js
node --check server/agent-profile.js
node --check shared/analysis.js
node --check shared/market-data.js
node --check shared/market-review.js
node --check mcp/candle-mcp-server.js
node -e "JSON.parse(require('fs').readFileSync('package.json', 'utf8'))"
```

## Production Server

```bash
NODE_ENV=production pnpm start
```

Optional port override:

```bash
PORT=3001 pnpm start
```

## API Smoke Test

```bash
curl 'http://localhost:3001/api/health'
curl 'http://localhost:3001/api/analyze?symbol=SPY&period=week&profile=swing'
```

## MCP Server

```bash
pnpm mcp
```

Tools:

- `analyze_candle`
- `analyze_symbols`

## Troubleshooting

If local ports are occupied:

```bash
pnpm stop
pnpm dev
```

## External Dependencies

The core app requires outbound access to Yahoo Finance chart data. The optional Hermes FI Market OS workflow also depends on a local Schwab market-data MCP environment outside this repo.
