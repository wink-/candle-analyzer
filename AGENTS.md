# Agent Instructions: candle-analyzer

## Project Purpose

Candle Analyzer is a local web app, HTTP API, and MCP server for deterministic OHLCV-derived candle analysis. It classifies the previous completed day, week, or month candle and provides profile-specific readiness/posture context.

<!-- PROJECTS-DOCS-START -->
## Documentation

`README.md` remains the repository overview and should not be overwritten by documentation automation. Supplemental project documentation lives in `docs/`. Start with `README.md` when present, then use `docs/index.md` for progressive disclosure.

### Key Docs

- `docs/index.md` - Entry point and navigation
- `docs/architecture.md` - Structure, subsystems, key files
- `docs/setup.md` - How to get running locally
- `docs/status.md` - Current phase, roadmap, what to work on next
- `docs/notes.md` - Gotchas, solutions, tribal knowledge
- `docs/log.md` - Chronological history of changes

### Doc Workflow

1. Read `README.md`, then `docs/index.md` for an overview.
2. Check `docs/status.md` to see what is next.
3. Read `docs/notes.md` for guardrails and gotchas before starting work.
4. Update `docs/status.md` when you complete tasks.
5. Add notes to `docs/notes.md` if you learn something non-obvious.
6. Log significant changes in `docs/log.md`.
7. Do not overwrite `README.md`; only update a marked `PROJECT-DOCS` block if explicitly asked.
<!-- PROJECTS-DOCS-END -->

## Hard Guardrails

- Deterministic OHLCV/candle/regime analysis only.
- Not investment advice.
- No buy/sell/hold recommendations.
- No order placement.
- No account access.
- No secrets in repo, logs, screenshots, docs, or generated reports.
- Options data, when used by Hermes workflows, is availability/context only and must not become an options trade recommendation.

## Key Files

- Frontend: `src/App.jsx`, `src/styles.css`
- Backend: `server/app.js`, `server/index.js`
- Agent/OpenAPI profile: `server/agent-profile.js`
- Core analysis: `shared/analysis.js`
- Yahoo data fetcher: `shared/market-data.js`
- FI review helpers: `shared/market-review.js`
- MCP server: `mcp/candle-mcp-server.js`
- Tests: `test/*.test.js`

## Standard Commands

```bash
pnpm install
pnpm dev
pnpm test
pnpm build
pnpm mcp
```

Before handoff, run:

```bash
pnpm test
pnpm build
```

## Architecture Rules

- Keep candle calculations provider-independent in `shared/analysis.js`.
- Keep data fetching isolated in `shared/market-data.js` or future provider modules.
- Keep Express routing in `server/app.js`.
- Keep React presentation in `src/App.jsx` and `src/styles.css`.
- Keep agent-facing schemas and guardrails synchronized between README, OpenAPI, MCP tools, and docs.
