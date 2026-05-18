# Candle Analyzer agent communication plan

## Goal
Make Candle Analyzer understandable and callable by agents without changing its core promise: deterministic OHLC-derived analysis only, no trade recommendations, no order placement, and no options-chain decisions.

## Terminology correction
The practical target is not a vague “ACP” implementation. The durable implementation should expose standard agent-readable profiles:

1. `/.well-known/agent.json` — compact agent profile for discovery.
2. `/agents.json` — friendly alias for the same project profile.
3. `/openapi.json` — formal API profile/schema for clients and agents.
4. Test dashboard registry at `https://test.streetcats.tech/agents.json` — lists lab projects and their agent profiles.

Later, if useful, add a true MCP server/tool so Hermes/Claude/Codex-style agents can call `analyze_candle` directly as a tool.

## Acceptance criteria

### Candle Analyzer profile endpoints
- `GET /agents.json` returns JSON describing Candle Analyzer, its guardrails, auth mode, and available tools.
- `GET /.well-known/agent.json` returns the same profile JSON.
- `GET /openapi.json` returns an OpenAPI 3.1 document for:
  - `GET /api/health`
  - `GET /api/analyze?symbol=SPY&period=week`
- The profile points to the OpenAPI document and the human dashboard.
- Guardrails explicitly state:
  - deterministic candle/regime analysis only
  - not investment advice
  - no options-chain analysis
  - no trade recommendations
  - no order placement

### Dashboard registry
- `https://test.streetcats.tech/agents.json` lists the Streetcats Test Lab and includes Candle Analyzer with:
  - human URL
  - agent profile URL
  - OpenAPI URL
  - status
- The visual dashboard links to the Candle Analyzer and can mention that agent profiles are available.

### Security/auth
- Basic auth remains on protected test-lab routes.
- ACME challenge paths remain public for certificate renewal.
- Agent profile endpoints may remain behind Basic Auth for now because the test lab is intentionally gated.

### Verification
- `pnpm test` passes.
- `pnpm build` passes.
- Production service responds locally.
- Authenticated curls confirm:
  - `/agents.json`
  - `/.well-known/agent.json`
  - `/openapi.json`
  - `/api/analyze?symbol=SPY&period=week`
- Unauthenticated curls still receive `401` through Nginx for test/project routes.

## Suggested implementation

### Backend
Add a small `server/agent-profile.js` module exporting:
- `agentProfile`
- `openApiDocument`

Then register routes in `server/index.js`:
- `/agents.json`
- `/.well-known/agent.json`
- `/openapi.json`

Keep schemas broad enough to avoid brittle over-specification, but include the main response fields: `symbol`, `analysisPeriod`, `periodStart`, `periodEnd`, `candle`, `regime`, `reasons`, `cautionFlags`, and `stats`.

### Dashboard
Update `/var/www/test.streetcats.tech/index.html` to add a small “Agent-readable” line or link.
Create `/var/www/test.streetcats.tech/agents.json` with the lab registry.

## Kanban task graph

1. `coder`: implement Candle Analyzer agent/OpenAPI profile endpoints.
2. `coder`: implement Streetcats test dashboard registry and dashboard link.
3. `reviewer`: review endpoint correctness, guardrails, auth behavior, and verify build/test/smoke checks.

The two coder tasks can run in parallel. The reviewer task depends on both.
