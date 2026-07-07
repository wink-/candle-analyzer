---
type: Notes
title: Learning Notes
description: Guardrails, data-source notes, profile semantics, and maintenance notes for Candle Analyzer.
tags: [notes, guardrails, market-data]
timestamp: 2026-07-07T00:00:00Z
---

# Learning Notes

## Product Principles

- Completed candles only.
- Deterministic OHLCV-derived output.
- No investment advice.
- No direct trade recommendations.
- No order placement.
- No hidden account or portfolio access.
- Keep profile language as posture/readiness/context, not directives.

## Data-Source Notes

Current core data source is Yahoo Finance chart data. Planned Schwab integration should remain a separate provider/context layer and should not change the deterministic candle engine.

## Timeframe Notes

- `day`: previous completed trading day; target horizon `next_day`.
- `week`: previous completed week; target horizon `next_week`.
- `month`: previous completed month; target horizon `next_month`.

## Profile Notes

- `investing`: months-to-years allocation context.
- `swing`: multi-day to multi-week watchlist context.
- `day`: SPX 0DTE opening-session environment context.
- `manager`: cross-strategy capital/risk oversight.

## Documentation Maintenance

When behavior changes, update README, AGENTS.md, `docs/status.md`, `server/agent-profile.js`, MCP tool descriptions, and tests where applicable.

## Validation Notes

- `node --check` works for local JavaScript syntax validation without running app code.
- `pnpm test` and `pnpm build` are the release-level checks when dependencies are available.
