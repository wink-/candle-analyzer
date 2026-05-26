# Plan: Integrate Schwab Market Data MCP with FI workflow and Candle Analyzer/Candleviewer

## Goal

Use the newly working read-only Schwab market-data MCP to improve two related systems:

1. FI / Financial Manager workflow: market-aware review of portfolio risk posture, income ideas, watchlists, and guardrails without account access or trade recommendations.
2. Candle Analyzer / candleviewer: replace or supplement Yahoo data with Schwab market data, add richer context such as quotes/options/market hours, and expose agent-ready endpoints/tools with careful decision-support language.

The output should support decisions like:

- Is the current market environment supportive, neutral, or unfavorable for adding risk?
- Are candidate symbols technically constructive enough to remain on a watchlist?
- Are options liquidity/expiration conditions worth further manual review?
- Does this week/month support the broader W2-optional/FI plan, or should the Financial Manager tighten risk?

It should not say “buy/sell this,” place orders, or store secrets/account numbers.

## Current context

- Schwab MCP is configured and verified healthy.
- Token file: `/home/ubuntu/.local/state/schwab-marketdata-mcp/token.json`
- Schwab server exposes read-only market-data tools: quotes, batch quotes, price history, option chains, expiration chains, market hours, movers, instrument lookup, streaming snapshots, health/cache stats.
- Candle Analyzer repo: `/home/ubuntu/candle-analyzer`
- Current app:
  - Frontend: `src/App.jsx`, `src/styles.css`
  - Backend: `server/app.js`
  - Shared deterministic analysis: `shared/analysis.js`
  - Current data fetcher: `shared/market-data.js`, using Yahoo chart data
  - MCP server: `mcp/candle-mcp-server.js`
  - Tests: `test/analysis.test.js`, `test/agent-profile.test.js`
- Existing design already separates profiles:
  - `investing`
  - `swing`
  - `day`
  - `manager`
- Existing README explicitly says candle-only, no option chains, no recommendations.
- That guardrail should stay true for the candle engine. Schwab enrichment should be a separate context/enrichment layer, not hidden inside core candle classification.

## Guiding principles

1. Keep Schwab integration read-only.
2. Keep secrets out of the app repo and UI.
3. Keep deterministic calculations separate from agent commentary.
4. Keep FI outputs in “risk posture / readiness / review” language.
5. Do not blur timeframes:
   - FI / Financial Manager: weeks to years, risk budget, cash/income context.
   - Investing profile: months to years.
   - Swing profile: daily/weekly candles.
   - Day / 0DTE profile: intraday/opening-session context only.
6. Make data provenance explicit: `source: yahoo`, `source: schwab`, `source: mixed`.
7. Add Schwab gradually: quote/price history first, options after the candle path is stable.

## Proposed architecture

### Phase 1: Add a market data adapter boundary

Create a clean provider interface so Candle Analyzer can use Yahoo or Schwab without rewriting analysis logic.

Likely files:

- Add/modify `shared/market-data.js`
- Possibly add:
  - `shared/providers/yahoo-provider.js`
  - `shared/providers/schwab-provider.js`
  - `shared/providers/normalize.js`

Provider contract:

```js
async function fetchDailyCandles({ symbol, period, source }) {
  return {
    symbol,
    source,
    candles: [
      { timestamp, dateKey, open, high, low, close, volume }
    ],
    metadata: {
      provider,
      fetchedAt,
      cacheStatus,
      adjusted: false
    }
  };
}
```

Schwab price-history mapping:

- `day`: daily candles; enough lookback for 8/20/50/200 SMA where possible.
- `week`: daily candles for ~2 years, then use existing weekly aggregation.
- `month`: daily candles for ~5 years, then use existing monthly aggregation.

Important: keep aggregation in `shared/analysis.js` so candle rules stay provider-independent.

### Phase 2: Backend API switches source safely

Extend `/api/analyze` with `source`:

```text
/api/analyze?symbol=SPY&period=week&profile=swing&source=schwab
```

Allowed source values:

- `yahoo` default initially
- `schwab`
- later `auto`, where Schwab is preferred if healthy and Yahoo is fallback

Response additions:

```json
{
  "dataSource": "schwab",
  "dataSourceStatus": "ok",
  "fetchedAt": "...",
  "cacheStatus": "hit|miss|null",
  "analysis": { ...existing... }
}
```

Failure behavior:

- If `source=schwab` and token is invalid: return clear 503-ish app error: “Schwab market data unavailable; re-auth required.”
- If `source=auto`: fall back to Yahoo and mark `dataSourceStatus: schwab_unavailable_yahoo_fallback`.

### Phase 3: Keep MCP usage out of browser runtime

The browser app should not call the Hermes MCP tools directly. Better options:

Option A, simplest local integration:
- Backend uses Schwab data through a local library/CLI or local HTTP wrapper if available.
- Candle Analyzer remains a normal web app.

Option B, Hermes-agent orchestration:
- Hermes uses Schwab MCP and Candle Analyzer MCP separately.
- Build higher-level Hermes prompts/cron jobs that call both and summarize.
- No code dependency between the two MCP servers.

Option C, app-owned Schwab provider:
- Add a small Node-side Schwab adapter only if we have a stable local API/client path.
- This is more work and creates token/process ownership questions.

Recommended near-term: Option B for FI workflow immediately, Option A/C only after deciding whether Candle Analyzer itself should own Schwab calls.

Reason: Hermes already has both MCP toolsets live. We can produce useful FI + candle summaries now without coupling two repos or exposing broker credentials to a web server.

### Phase 4: Add “Schwab Context” enrichment, separate from candle classification

Add a new endpoint or response section:

```text
/api/context?symbol=SPY&profile=swing
```

Or add optional `includeContext=quote,options,marketHours` to `/api/analyze`.

Recommended structure:

```json
{
  "quote": {
    "last": 743.74,
    "bid": 743.64,
    "ask": 744.28,
    "volume": 41762006,
    "asOf": "..."
  },
  "marketHours": {
    "equityMarketOpen": true,
    "session": "regular|pre|post|closed"
  },
  "optionsContext": {
    "availableExpirations": [...],
    "nearestExpiration": "...",
    "liquidityFlags": [...],
    "ivContext": "available|unavailable"
  }
}
```

Do not mix options data into the candle score at first. Present it as context and risk flags.

### Phase 5: FI / Financial Manager workflow

Create an agent-level workflow that uses both MCPs and outputs a weekly/monthly review.

Inputs:

- Core market symbols: SPY, QQQ, IWM, DIA, TLT, GLD, UUP/VIX proxy if available.
- User watchlist symbols, caller-supplied instead of hard-coded into MCP.
- Periods:
  - weekly for swing/FI risk budget
  - monthly for long-term FI allocation posture
  - daily for near-term watchlist status

Workflow:

1. Call Schwab health/cache stats.
2. Call candle analyzer for core symbols by weekly and monthly periods.
3. Call Schwab quotes for core symbols and watchlist.
4. Optional: call Schwab option expiration chain for income/covered-call candidates.
5. Produce a Financial Manager summary:
   - Market regime: constructive / mixed / defensive.
   - Risk budget: normal / cautious / defensive.
   - Watchlist: candidates to watch, not trades to take.
   - Income context: symbols with options data worth manual review.
   - FI impact: whether current environment favors staying disciplined, raising cash, avoiding 0DTE overreach, or allowing normal-sized activity.

Output contract:

```json
{
  "asOf": "...",
  "managerPosture": "normal|cautious|defensive",
  "marketRegime": "constructive|mixed|risk_off",
  "riskBudget": {
    "investing": "normal|selective|pause",
    "swing": "normal|reduced|pause",
    "dayTrading": "normal|strict_only|pause"
  },
  "reasons": [],
  "watchlist": [],
  "incomeReviewCandidates": [],
  "guardrailFlags": [],
  "notAdvice": true
}
```

### Phase 6: UI additions for Candle Analyzer

Add compact UI controls:

- Source selector: Yahoo / Schwab / Auto
- Profile selector already exists or should remain: Investing / Swing / Day / Manager
- Optional “Schwab context” toggle
- Data-source badge:
  - `Schwab live/cache hit`
  - `Yahoo fallback`
  - `Schwab unavailable: reauth needed`

Add panels:

1. Candle Classification — existing deterministic output.
2. Profile Readiness — existing profile output.
3. Schwab Market Context — quote / market hours / options context.
4. FI Manager Note — risk-budget wording only, not trading advice.

### Phase 7: Agent-ready interface updates

Update `server/agent-profile.js` and `/openapi.json` to declare:

- `source` query parameter
- optional context fields
- explicit limitations:
  - no account access
  - no order placement
  - no recommendations
  - market-data-only Schwab integration

Update MCP server `mcp/candle-mcp-server.js` if Candle Analyzer itself gets source/context support.

Potential new MCP tools:

- `analyze_candle_with_context`
- `analyze_symbols_with_context`
- `financial_manager_market_review`

But only add these after the backend/API data contract is stable. Otherwise Hermes can orchestrate Schwab MCP + Candle MCP directly without new tools.

## Concrete implementation steps

### Step 1: Document the integration boundary

Create a short design doc in the repo, e.g.:

`docs/schwab-fi-integration.md`

Include:

- read-only scope
- data-source contract
- FI Manager output language
- secrets/token ownership
- no-trade-recommendation guardrails

### Step 2: Add provider abstraction around current Yahoo fetcher

Refactor `shared/market-data.js` so current behavior remains default.

Tests:

- Existing `pnpm test` must pass.
- Add tests proving Yahoo path returns the same normalized candle shape.

### Step 3: Decide how Candle Analyzer accesses Schwab

Before coding the adapter, choose one of:

- Hermes-only orchestration now, no app-level Schwab dependency.
- App-level adapter later, probably via a local service or direct SDK if available.

Recommendation: start with Hermes-only orchestration and add app-level adapter only if the web UI needs direct Schwab source selection.

### Step 4: Build FI market-review prompt/job outside app first

Use Hermes tools directly:

- `mcp_schwab_marketdata_health_check`
- `mcp_schwab_marketdata_get_quotes`
- `mcp_schwab_marketdata_get_option_expiration_chain`
- `mcp_candle_analyzer_analyze_symbols`

Create a repeatable manual command/prompt first, then optionally cron it weekly.

Suggested cadence:

- Weekly after Friday close or weekend: FI/Manager review.
- Daily only for watchlist, not FI allocation changes.
- Intraday only for day-trading readiness, not long-term decisions.

### Step 5: Add Schwab quote/options enrichment endpoint if needed

If the UI needs it, implement a backend endpoint that returns Schwab context separately from candle analysis.

Likely files:

- `server/app.js`
- `shared/schwab-context.js` or provider file
- `src/App.jsx`
- `src/styles.css`
- tests under `test/`

### Step 6: Update agent metadata and MCP contract

After endpoints are stable:

- Update `server/agent-profile.js`
- Update `mcp/candle-mcp-server.js`
- Update README
- Add tests for OpenAPI/agent profile shape

### Step 7: Validate end-to-end

Validation checklist:

1. `pnpm test`
2. `pnpm build`
3. `hermes mcp test candle-analyzer`
4. `hermes mcp test schwab-marketdata`
5. Schwab health returns healthy.
6. Analyze SPY weekly via candle MCP.
7. Get SPY quote via Schwab MCP.
8. Run manual FI Manager summary using both.
9. Verify output avoids buy/sell recommendations.
10. Verify no secrets are printed or committed.

## Files likely to change if implemented in repo

Core likely changes:

- `/home/ubuntu/candle-analyzer/shared/market-data.js`
- `/home/ubuntu/candle-analyzer/server/app.js`
- `/home/ubuntu/candle-analyzer/src/App.jsx`
- `/home/ubuntu/candle-analyzer/src/styles.css`
- `/home/ubuntu/candle-analyzer/mcp/candle-mcp-server.js`
- `/home/ubuntu/candle-analyzer/server/agent-profile.js`
- `/home/ubuntu/candle-analyzer/README.md`
- `/home/ubuntu/candle-analyzer/test/analysis.test.js`
- `/home/ubuntu/candle-analyzer/test/agent-profile.test.js`

Possible new files:

- `/home/ubuntu/candle-analyzer/docs/schwab-fi-integration.md`
- `/home/ubuntu/candle-analyzer/shared/providers/yahoo-provider.js`
- `/home/ubuntu/candle-analyzer/shared/providers/schwab-provider.js`
- `/home/ubuntu/candle-analyzer/shared/schwab-context.js`
- `/home/ubuntu/candle-analyzer/test/market-data-provider.test.js`
- `/home/ubuntu/candle-analyzer/test/schwab-context.test.js`

Hermes-side possible additions:

- A reusable skill or prompt for “FI market review with Schwab + candle analyzer.”
- Optional cron job for weekly review, but only after the manual workflow is tuned.

## Risks and tradeoffs

### Token freshness

Schwab token is valid now but can require re-auth if refresh goes stale. Any UI/cron should surface “reauth needed” clearly instead of failing mysteriously.

### Coupling risk

If Candle Analyzer directly depends on the Schwab MCP process, the web app becomes harder to run independently. Prefer orchestration through Hermes first.

### Data differences

Yahoo and Schwab OHLC may differ due to adjustments, timestamps, or market-session handling. The UI should show source and avoid mixing series silently.

### Options temptation

Option chains can make the app feel like a trade recommender. Keep options as context: liquidity, expiration availability, premium/risk flags. Do not score “best option trade.”

### FI overreach

FI planning should use market context as one input, not as a reason to constantly change the long-term plan. Weekly/monthly cadence is safer than overreacting to daily noise.

## Open questions

1. Should Candle Analyzer itself own Schwab data access, or should Hermes combine Schwab MCP + Candle MCP externally?
2. What symbols are in the default FI dashboard/watchlist?
3. Do we want a weekly Telegram/CLI review cron, or only manual on-demand summaries?
4. Should option-chain context start with SPY/SPX/QQQ only, or include income candidates from the portfolio/watchlist?
5. Do we want to introduce account/position data later, or keep this strictly market-data-only?

## Recommended next move

Do not start by wiring Schwab directly into the web UI.

Start with an on-demand Hermes “FI Market Review” workflow that calls both MCPs, because that uses the working plumbing immediately and avoids coupling. Once the output format feels useful, move the stable parts into Candle Analyzer endpoints/UI.

Suggested first implementation task:

Build a small Hermes-side review script/prompt that takes a symbol list and emits the Financial Manager JSON/text summary from:

- Schwab health + quotes
- Candle Analyzer weekly/monthly classifications
- optional option-expiration availability

Then review the output manually for a week before making it a permanent UI feature or cron job.
