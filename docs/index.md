---
okf_version: "0.1"
---

# Candle Analyzer Documentation

## Overview

* [Architecture](architecture.md) - Runtime shape, subsystems, and file layout.
* [Setup](setup.md) - How to get running locally.
* [Status](status.md) - Current phase and roadmap.
* [Notes](notes.md) - Gotchas and tribal knowledge.
* [Log](log.md) - Chronological history of changes.

## Project Info

- **Repository**: [candle-analyzer](https://github.com/wink-/candle-analyzer)
- **Language**: JavaScript
- **Description**: Deterministic OHLC candle analyzer with MCP server for AI agent integration.

## Public Surfaces

- Web app: `http://localhost:5173` in development.
- Backend API: `http://localhost:3001`.
- Health: `GET /api/health`.
- Analysis: `GET /api/analyze?symbol=SPY&period=week&profile=swing`.
- Agent profile: `GET /agents.json`.
- Well-known agent profile: `GET /.well-known/agent.json`.
- OpenAPI: `GET /openapi.json`.
- MCP server: `pnpm mcp`.

## Guardrails

This project is decision-support software only. It does not provide investment advice, trade recommendations, order placement, or account access.

## Ownership Notes

- `README.md` is the repository overview and should not be overwritten by docs automation.
- This `docs/` folder contains supplemental OKF-style project documentation for humans and agents.
- If a README docs pointer is needed, update only a marked `PROJECT-DOCS` block.
