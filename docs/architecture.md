---
type: Architecture
title: Architecture
description: Runtime shape, data flow, public surfaces, and key files for Candle Analyzer.
tags: [architecture, node, react, express, mcp]
timestamp: 2026-07-07T00:00:00Z
---

# Architecture

## Overview

Candle Analyzer is a small Node/React application with shared deterministic analysis logic used by the web app, HTTP API, tests, Hermes scripts, and MCP server.

## Components

```text
React UI
  -> /api/analyze
Express server
  -> shared/market-data.js
  -> Yahoo Finance chart API
  -> shared/analysis.js
  -> JSON analysis result
```

## Main Directories

- `src/` - React frontend.
- `server/` - Express app and agent/OpenAPI profile.
- `shared/` - provider-independent analysis and market-review helpers.
- `mcp/` - stdio MCP server exposing read-only candle tools.
- `test/` - Node test suite.
- `.hermes/` - local agent workflows/plans/scripts for FI market review.

## Key Files

- `package.json` - pnpm scripts and dependency declarations.
- `server/app.js` - Express routes, static serving, and API request handling.
- `server/index.js` - server entry point.
- `server/agent-profile.js` - agent profile and OpenAPI document.
- `shared/analysis.js` - provider-independent candle grouping, scoring, profile output, and API response building.
- `shared/market-data.js` - Yahoo Finance chart fetcher.
- `shared/market-review.js` - FI market review helpers.
- `mcp/candle-mcp-server.js` - stdio MCP tools.
- `src/App.jsx` and `src/styles.css` - React UI and styling.

## Data Source

The core app currently fetches Yahoo Finance chart data from `query1.finance.yahoo.com`. Daily bars are normalized and then grouped into daily, weekly, or monthly candles.

## Analysis Pipeline

1. Sanitize symbol.
2. Validate period/profile.
3. Fetch daily OHLCV candles.
4. Normalize Yahoo chart response.
5. Group candles by requested period.
6. Select the previous completed candle.
7. Calculate body, wick, range, close location, moving averages, volume/range context.
8. Score and classify regime.
9. Build profile-specific posture/readiness output.
10. Return API response.

## API Endpoints

- `GET /api/health`
- `GET /api/analyze`
- `GET /agents.json`
- `GET /.well-known/agent.json`
- `GET /openapi.json`

## Agent Surfaces

- HTTP discovery: `/agents.json`, `/.well-known/agent.json`, `/openapi.json`.
- MCP tools: `analyze_candle`, `analyze_symbols`.

## Guardrail Architecture

Guardrail language appears in README, `server/agent-profile.js`, `mcp/candle-mcp-server.js`, `.hermes/workflows/fi-market-review.md`, and generated FI Market OS reports. Keep these synchronized when changing project behavior.
