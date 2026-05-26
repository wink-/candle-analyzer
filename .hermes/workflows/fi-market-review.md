# FI Market Review Workflow

Purpose: combine read-only Schwab market data with deterministic Candle Analyzer output to produce a Financial Manager / CIO-style market review.

Guardrails:
- Read-only market/reference data only.
- No order placement, no account access, no direct buy/sell instructions.
- Use readiness, environment quality, confirmation, invalidation, risk posture, and guardrail language.
- Keep Candle Analyzer classifications separate from Schwab quote/options context.
- Treat output as decision support for manual review, not investment advice.

Default symbol sets:
- Broad market: SPY, QQQ, IWM, DIA, TLT, GLD
- Wheel/watchlist starter set from prior Wheel Scanner context: SOXL, BE, MU, DELL, SMCI
- VIX note: Schwab `get_quotes` rejected plain `VIX` in validation; use Schwab-supported index syntax only after instrument lookup confirms the symbol.

On-demand local runner:

```bash
cd /home/ubuntu/candle-analyzer
.hermes/scripts/run-fi-market-review.sh
```

The runner writes a timestamped Markdown report under `.hermes/market-reviews/`. If Schwab health or OAuth is not usable, it writes a short blocked report instead of fabricating market context.

Run sequence in Hermes:

1. Schwab health
   - Tool: `mcp_schwab_marketdata_health_check`
   - Require `overall_status: healthy` and `token_state: valid` before relying on live data.
   - If unhealthy or stale, stop and ask for OAuth refresh rather than producing a market review from stale data.

2. Broad market Schwab quotes
   - Tool: `mcp_schwab_marketdata_get_quotes`
   - Args: `{ "symbols": ["SPY", "QQQ", "IWM", "DIA", "TLT", "GLD"], "fields": ["QUOTE"] }`
   - Important: quote field enum is uppercase `QUOTE`, not `quote`.

3. Broad market Candle Analyzer classifications
   - Tool: `mcp_candle_analyzer_analyze_symbols`
   - Args: `{ "symbols": ["SPY", "QQQ", "IWM", "DIA", "TLT", "GLD"], "period": "week" }`
   - Optional additional run for `period: "month"` when the user asks for FI/long-horizon posture.

4. Wheel/watchlist quote pass
   - Tool: `mcp_schwab_marketdata_get_quotes`
   - Args: `{ "symbols": ["SOXL", "BE", "MU", "DELL", "SMCI"], "fields": ["QUOTE"] }`

5. Wheel/watchlist candle pass
   - Tool: `mcp_candle_analyzer_analyze_symbols`
   - Args: `{ "symbols": ["SOXL", "BE", "MU", "DELL", "SMCI"], "period": "week" }`

6. Options availability/context pass
   - Tool: `mcp_schwab_marketdata_get_option_expiration_chain`
   - Start with one or two symbols before expanding to the full watchlist.
   - For option-chain review, use `mcp_schwab_marketdata_get_option_chain` with a narrow `strike_count` and an expiration window; summarize liquidity/spread/delta/IV context only.

Output contract:

```json
{
  "asOf": "ISO timestamp",
  "dataSources": ["schwab-marketdata", "candle-analyzer"],
  "schwabHealth": {
    "overallStatus": "healthy|degraded|unhealthy",
    "tokenState": "valid|missing|stale|unknown",
    "tokenExpiresInDays": 0
  },
  "managerPosture": "normal|cautious|defensive",
  "marketRegime": "constructive|mixed|risk_off",
  "riskBudget": {
    "investing": "normal|selective|pause",
    "swing": "normal|reduced|pause",
    "dayTrading": "normal|strict_only|pause",
    "incomeWheel": "normal_review|selective_review|pause"
  },
  "reasons": [],
  "broadMarket": [],
  "watchlistReadiness": [],
  "incomeReviewCandidates": [],
  "guardrailFlags": [],
  "nextChecks": [],
  "notAdvice": true
}
```

Manager posture heuristic for the first MVP:
- `normal`: most broad-market candles are constructive and guardrail flags are limited.
- `cautious`: mixed broad-market evidence, elevated caution flags, stretched leaders, weak bonds/defensive assets, or watchlist names are extended.
- `defensive`: broad risk-off candle evidence, many bearish classifications, or severe liquidity/spread/token/data warnings.

Income/wheel readiness language:
- `worth manual review`: quote/candle context is not hostile, options exist, and no obvious data/guardrail block appeared.
- `selective only`: trend/candle is mixed, price is extended, or caution flags are elevated.
- `defer`: bearish/hostile candle context, data issue, or spread/liquidity context is unsuitable.

Report sections:
1. Data health and timestamp.
2. Financial Manager posture.
3. Broad market read.
4. Risk budget by arm.
5. Wheel/watchlist readiness table.
6. Guardrails and invalidation/confirmation notes.
7. Next checks.

Suggested phrasing:
- "Environment quality is mixed but not broken."
- "Risk budget should stay selective until confirmation improves."
- "This is a watchlist/readiness read, not a trade recommendation."
- "Manual review needed before any income strategy decision."
