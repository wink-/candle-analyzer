export function classifyManagerPosture(broadAnalyses = []) {
  const total = broadAnalyses.length || 1;
  const bearishCount = broadAnalyses.filter((item) => item?.regime?.label === 'bearish' || item?.regime?.score <= -25).length;
  const elevatedCount = broadAnalyses.filter((item) => item?.regime?.riskLevel === 'elevated' || (item?.cautionFlags?.length ?? 0) >= 2).length;
  const constructiveCount = broadAnalyses.filter((item) => (item?.regime?.score ?? 0) >= 25 && (item?.cautionFlags?.length ?? 0) <= 1).length;
  const avgScore = broadAnalyses.reduce((sum, item) => sum + (item?.regime?.score ?? 0), 0) / total;

  const reasons = [];
  if (bearishCount) reasons.push(`${bearishCount} broad-market symbol(s) are bearish or materially negative.`);
  if (elevatedCount) reasons.push(`${elevatedCount} broad-market symbol(s) carry elevated risk or multiple caution flags.`);
  if (constructiveCount) reasons.push(`${constructiveCount} broad-market symbol(s) remain constructive.`);
  reasons.push(`Average broad-market candle score is ${avgScore.toFixed(1)}.`);

  if (bearishCount >= Math.ceil(total / 2) || avgScore <= -20) {
    return { posture: 'defensive', marketRegime: 'risk_off', avgScore, reasons };
  }
  if (elevatedCount >= 2 || bearishCount >= 1 || avgScore < 20) {
    return { posture: 'cautious', marketRegime: 'mixed', avgScore, reasons };
  }
  return { posture: 'normal', marketRegime: 'constructive', avgScore, reasons };
}

export function classifyRiskBudget(posture) {
  if (posture === 'defensive') {
    return {
      investing: 'pause_new_risk',
      swing: 'pause',
      dayTrading: 'pause_or_paper_only',
      incomeWheel: 'pause',
    };
  }
  if (posture === 'cautious') {
    return {
      investing: 'selective',
      swing: 'reduced',
      dayTrading: 'strict_only',
      incomeWheel: 'selective_review',
    };
  }
  return {
    investing: 'normal',
    swing: 'normal',
    dayTrading: 'normal',
    incomeWheel: 'normal_review',
  };
}

export function summarizeOptionAvailability(symbol, chain) {
  const expirations = Array.isArray(chain?.expirationList) ? chain.expirationList : [];
  const hasExpirations = expirations.length > 0;
  return {
    symbol,
    hasExpirations,
    expirationCount: expirations.length,
    firstExpiration: expirations[0]?.expirationDate ?? expirations[0]?.date ?? null,
    context: hasExpirations
      ? `${expirations.length} option expirations available for manual liquidity/premium review.`
      : 'No option expirations were returned; income/wheel review should defer for this symbol.',
  };
}

export function classifyWatchlistReadiness(analysis, optionSummary = {}) {
  const score = analysis?.regime?.score ?? 0;
  const label = analysis?.regime?.label ?? 'unknown';
  const flags = analysis?.cautionFlags ?? [];
  const optionsOk = optionSummary.hasExpirations !== false;

  let readiness = 'selective only';
  const reasons = [];

  if (!optionsOk) {
    readiness = 'defer';
    reasons.push('options availability is not confirmed');
  } else if (label === 'bearish' || score <= -25) {
    readiness = 'defer';
    reasons.push('completed-candle context is hostile or bearish');
  } else if (flags.length >= 2 || label === 'cautionary' || analysis?.regime?.riskLevel === 'elevated') {
    readiness = 'selective only';
    reasons.push('caution flags or extension require confirmation first');
  } else if (score >= 25) {
    readiness = 'worth manual review';
    reasons.push('candle context is constructive enough for watchlist review');
  } else {
    reasons.push('candle context is mixed and needs confirmation');
  }

  return {
    symbol: analysis?.symbol,
    readiness,
    score,
    label,
    setupScore: analysis?.profile?.setupScore ?? null,
    riskLevel: analysis?.regime?.riskLevel ?? 'unknown',
    cautionFlags: flags,
    optionContext: optionSummary.context ?? 'Options context not checked.',
    reason: `${reasons.join('; ')}. This is readiness context for manual review only, not an action directive.`,
  };
}

export function makeProfileSnapshot(symbol, daily, weekly, monthly) {
  const weeklyProfile = weekly?.profile ?? null;
  const isManagerProfile = weeklyProfile?.name === 'Financial Manager';
  return {
    symbol,
    manager: isManagerProfile ? weeklyProfile : null,
    investing: monthly?.profile ?? (!isManagerProfile ? weeklyProfile : null),
    swing: !isManagerProfile ? (weeklyProfile ?? daily?.profile ?? null) : null,
    dayTrading: daily?.profile ?? null,
    candleStack: {
      day: daily ? { label: daily.regime.label, score: daily.regime.score, flags: daily.cautionFlags } : null,
      week: weekly ? { label: weekly.regime.label, score: weekly.regime.score, flags: weekly.cautionFlags } : null,
      month: monthly ? { label: monthly.regime.label, score: monthly.regime.score, flags: monthly.cautionFlags } : null,
    },
  };
}

export function formatMarkdownReport({ asOf, schwabHealth, broad = [], watchlist = [], options = {}, profileSnapshots = [], posture }) {
  const riskBudget = classifyRiskBudget(posture.posture);
  const optionRows = Object.values(options);
  const watchRows = watchlist.map((item) => classifyWatchlistReadiness(item, options[item.symbol]));

  const lines = [];
  lines.push(`# FI Market OS Review — ${asOf.slice(0, 10)}`);
  lines.push('');
  lines.push('Decision-support only. Readiness, environment quality, confirmation, invalidation, and guardrail language only — not investment advice.');
  lines.push('');
  lines.push('## Data health');
  lines.push('');
  lines.push(`- As of: ${asOf}`);
  lines.push(`- Schwab health: ${schwabHealth?.overall_status ?? schwabHealth?.overallStatus ?? 'unknown'}`);
  lines.push(`- Schwab token: ${schwabHealth?.token_state ?? schwabHealth?.tokenState ?? 'unknown'}`);
  lines.push(`- Token days left: ${schwabHealth?.token_expires_in_days ?? schwabHealth?.tokenExpiresInDays ?? 'unknown'}`);
  lines.push('- Candle source: Yahoo OHLC via Candle Analyzer shared analysis');
  lines.push('- Quote/options source: Schwab read-only market data');
  lines.push('');
  lines.push('## Financial Manager posture');
  lines.push('');
  lines.push(`- Manager posture: ${posture.posture}`);
  lines.push(`- Market regime: ${posture.marketRegime}`);
  for (const reason of posture.reasons) lines.push(`- ${reason}`);
  lines.push('');
  lines.push('## Risk budget by arm');
  lines.push('');
  lines.push('| Arm | Budget | Use |');
  lines.push('| --- | --- | --- |');
  lines.push(`| Investing | ${riskBudget.investing} | Monthly/weekly allocation posture; do not let daily noise rewrite FI plan. |`);
  lines.push(`| Swing trading | ${riskBudget.swing} | Completed daily/weekly candles; require confirmation and invalidation levels. |`);
  lines.push(`| SPX 0DTE/day trading | ${riskBudget.dayTrading} | Opening-session only; hard max-loss/max-trades/no-revenge guardrails. |`);
  lines.push(`| Income/Wheel | ${riskBudget.incomeWheel} | Manual options/liquidity/premium review only. |`);
  lines.push('');
  lines.push('## Broad market read');
  lines.push('');
  lines.push('| Symbol | Last | Weekly label | Score | Risk | Flags |');
  lines.push('| --- | ---: | --- | ---: | --- | --- |');
  for (const item of broad) {
    lines.push(`| ${item.symbol} | ${item.quote?.lastPrice ?? ''} | ${item.regime.label} | ${item.regime.score} | ${item.regime.riskLevel} | ${(item.cautionFlags ?? []).join('; ') || 'none'} |`);
  }
  lines.push('');
  lines.push('## Watchlist readiness');
  lines.push('');
  lines.push('| Symbol | Last | Readiness | Candle | Score | Option context |');
  lines.push('| --- | ---: | --- | --- | ---: | --- |');
  for (const row of watchRows) {
    const source = watchlist.find((item) => item.symbol === row.symbol);
    lines.push(`| ${row.symbol} | ${source?.quote?.lastPrice ?? ''} | ${row.readiness} | ${row.label} | ${row.score} | ${row.optionContext} |`);
  }
  lines.push('');
  lines.push('## Profile snapshots');
  lines.push('');
  for (const snapshot of profileSnapshots) {
    lines.push(`### ${snapshot.symbol}`);
    if (snapshot.manager) lines.push(`- Manager: ${snapshot.manager.setupQuality} (${snapshot.manager.setupScore}) — ${snapshot.manager.posture}`);
    if (snapshot.investing) lines.push(`- Investing: ${snapshot.investing.setupQuality} (${snapshot.investing.setupScore}) — ${snapshot.investing.posture}`);
    if (snapshot.swing) lines.push(`- Swing: ${snapshot.swing.setupQuality} (${snapshot.swing.setupScore}) — ${snapshot.swing.posture}`);
    if (snapshot.dayTrading) lines.push(`- Day trading: ${snapshot.dayTrading.setupQuality} (${snapshot.dayTrading.setupScore}) — ${snapshot.dayTrading.posture}`);
    lines.push('');
  }
  lines.push('## Options availability context');
  lines.push('');
  for (const row of optionRows) lines.push(`- ${row.symbol}: ${row.context}`);
  if (!optionRows.length) lines.push('- No options context requested.');
  lines.push('');
  lines.push('## Guardrails and next checks');
  lines.push('');
  lines.push('- Keep investing, swing trading, and day trading in separate capital/risk buckets.');
  lines.push('- Require profile-specific confirmation before adding risk; define invalidation before entry.');
  lines.push('- Pause or reduce active risk after max-loss events, rule breaks, correlated overexposure, or degraded data health.');
  lines.push('- Next: review candidates manually for earnings, liquidity/spread, position size, and account-level risk before any action.');
  lines.push('');
  return lines.join('\n');
}
