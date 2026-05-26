const NY_TIMEZONE = 'America/New_York';

function asNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function sanitizeSymbol(input) {
  const symbol = String(input ?? 'SPY').trim().toUpperCase();
  return symbol.replace(/[^A-Z0-9.\-]/g, '').slice(0, 15) || 'SPY';
}

export function formatPercent(value, digits = 1) {
  if (!Number.isFinite(value)) return '—';
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}%`;
}

export function formatNumber(value, digits = 2) {
  if (!Number.isFinite(value)) return '—';
  return value.toFixed(digits);
}

export function formatDateOnly(timestamp) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: NY_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(timestamp * 1000));
}

function parseDateKey(dateKey) {
  return new Date(`${dateKey}T00:00:00Z`);
}

function weekKeyFromDateKey(dateKey) {
  const date = parseDateKey(dateKey);
  const day = date.getUTCDay();
  const diff = (day + 6) % 7;
  const monday = new Date(date);
  monday.setUTCDate(date.getUTCDate() - diff);
  return monday.toISOString().slice(0, 10);
}

function monthKeyFromDateKey(dateKey) {
  return dateKey.slice(0, 7);
}

export function mapPeriodToYahooConfig(period) {
  switch (period) {
    case 'day':
      return { range: '6mo', interval: '1d', targetHorizon: 'next_day' };
    case 'month':
      return { range: '5y', interval: '1d', targetHorizon: 'next_month' };
    case 'week':
    default:
      return { range: '2y', interval: '1d', targetHorizon: 'next_week' };
  }
}

export function buildCandleFromBars(bars, meta = {}) {
  if (!bars.length) return null;
  const open = bars[0].open;
  const close = bars[bars.length - 1].close;
  const high = Math.max(...bars.map((bar) => bar.high));
  const low = Math.min(...bars.map((bar) => bar.low));
  const volume = bars.reduce((sum, bar) => sum + (bar.volume ?? 0), 0);
  return {
    ...meta,
    open,
    high,
    low,
    close,
    volume,
  };
}

export function groupDailyCandles(dailyCandles, period) {
  if (!Array.isArray(dailyCandles) || dailyCandles.length === 0) return [];

  if (period === 'day') {
    return dailyCandles.map((candle) => ({
      ...candle,
      periodKey: candle.dateKey,
      periodStart: candle.dateKey,
      periodEnd: candle.dateKey,
      periodLabel: candle.dateKey,
    }));
  }

  const buckets = new Map();
  for (const candle of dailyCandles) {
    const key = period === 'week' ? weekKeyFromDateKey(candle.dateKey) : monthKeyFromDateKey(candle.dateKey);
    if (!buckets.has(key)) {
      buckets.set(key, []);
    }
    buckets.get(key).push(candle);
  }

  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([periodKey, candles]) => {
      const aggregated = buildCandleFromBars(candles, {
        periodKey,
        periodStart: candles[0].dateKey,
        periodEnd: candles[candles.length - 1].dateKey,
        periodLabel: periodKey,
      });
      return aggregated;
    });
}

export function normalizeYahooDailyData(chartResult) {
  const timestamps = chartResult?.timestamp ?? [];
  const quote = chartResult?.indicators?.quote?.[0] ?? {};
  const opens = quote.open ?? [];
  const highs = quote.high ?? [];
  const lows = quote.low ?? [];
  const closes = quote.close ?? [];
  const volumes = quote.volume ?? [];

  const candles = [];
  for (let i = 0; i < timestamps.length; i += 1) {
    const open = asNumber(opens[i]);
    const high = asNumber(highs[i]);
    const low = asNumber(lows[i]);
    const close = asNumber(closes[i]);
    if ([open, high, low, close].some((value) => value == null)) continue;
    candles.push({
      timestamp: timestamps[i],
      dateKey: formatDateOnly(timestamps[i]),
      open,
      high,
      low,
      close,
      volume: asNumber(volumes[i]) ?? 0,
    });
  }
  return candles;
}

export function computeSmaSeries(closes, period) {
  const values = [];
  let sum = 0;
  for (let i = 0; i < closes.length; i += 1) {
    sum += closes[i];
    if (i >= period) {
      sum -= closes[i - period];
    }
    if (i >= period - 1) {
      values.push(sum / period);
    } else {
      values.push(null);
    }
  }
  return values;
}

function ratio(numerator, denominator) {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return null;
  return numerator / denominator;
}

function pct(numerator, denominator) {
  const value = ratio(numerator, denominator);
  return value == null ? null : value * 100;
}

function round(value, digits = 2) {
  if (!Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function latestFinite(values, index) {
  for (let i = index; i >= 0; i -= 1) {
    if (Number.isFinite(values[i])) return { value: values[i], index: i };
  }
  return { value: null, index: -1 };
}

function closestPriorFinite(values, index, offset) {
  const targetIndex = index - offset;
  if (targetIndex < 0) return { value: null, index: -1 };
  return latestFinite(values, targetIndex);
}

function average(values) {
  const filtered = values.filter((value) => Number.isFinite(value));
  if (!filtered.length) return null;
  return filtered.reduce((sum, value) => sum + value, 0) / filtered.length;
}

function formatBias(score) {
  if (score >= 25) return 'bullish';
  if (score <= -25) return 'bearish';
  return 'neutral';
}

function buildRiskLevel(score, cautionFlags) {
  if (cautionFlags.length >= 2 || Math.abs(score) < 15 && cautionFlags.length >= 1) return 'elevated';
  if (Math.abs(score) >= 60) return 'moderate';
  if (Math.abs(score) >= 25) return 'moderate';
  return cautionFlags.length ? 'elevated' : 'calm';
}

function classifyScore(score, cautionFlags) {
  if ((cautionFlags.length >= 2 && Math.abs(score) < 40) || cautionFlags.includes('Extreme range expansion')) {
    return 'cautionary';
  }
  if (score >= 60) return 'bullish';
  if (score >= 25) return 'neutral-bullish';
  if (score > -25) return 'neutral';
  if (score > -60) return 'neutral-bearish';
  return 'bearish';
}

export function analyzePeriodCandles({ symbol, period, dailyCandles }) {
  const groupedCandles = groupDailyCandles(dailyCandles, period);
  if (groupedCandles.length < 2) {
    throw new Error(`Not enough completed candles to analyze ${symbol} for ${period}.`);
  }

  const selectedIndex = groupedCandles.length - 2;
  const selected = groupedCandles[selectedIndex];
  const previous = groupedCandles[selectedIndex - 1] ?? null;
  const windowStart = Math.max(0, selectedIndex - 8);
  const contextCandles = groupedCandles.slice(windowStart, selectedIndex + 1);

  const closes = groupedCandles.map((candle) => candle.close);
  const selectedCloseIndex = selectedIndex;
  const sma8 = computeSmaSeries(closes, 8);
  const sma20 = computeSmaSeries(closes, 20);
  const sma50 = computeSmaSeries(closes, 50);
  const sma200 = computeSmaSeries(closes, 200);
  const averageVolume = average(groupedCandles.slice(Math.max(0, selectedIndex - 10), selectedIndex).map((candle) => candle.volume));
  const averageRange = average(groupedCandles.slice(Math.max(0, selectedIndex - 10), selectedIndex).map((candle) => candle.high - candle.low));

  const range = selected.high - selected.low;
  const body = Math.abs(selected.close - selected.open);
  const upperWick = selected.high - Math.max(selected.open, selected.close);
  const lowerWick = Math.min(selected.open, selected.close) - selected.low;
  const closeLocation = ratio(selected.close - selected.low, range);
  const bodyPercentOfRange = pct(body, range);
  const upperWickPercentOfRange = pct(upperWick, range);
  const lowerWickPercentOfRange = pct(lowerWick, range);
  const weeklyChangePercent = pct(selected.close - selected.open, selected.open);
  const changeFromPreviousClosePercent = previous ? pct(selected.close - previous.close, previous.close) : null;
  const gapPercent = previous ? pct(selected.open - previous.close, previous.close) : null;
  const direction = selected.close >= selected.open ? 'bullish' : 'bearish';
  const color = direction === 'bullish' ? 'green' : 'red';

  const sma8Value = sma8[selectedCloseIndex] ?? null;
  const sma20Value = sma20[selectedCloseIndex] ?? null;
  const sma50Value = sma50[selectedCloseIndex] ?? null;
  const sma200Value = sma200[selectedCloseIndex] ?? null;
  const sma20Prev = closestPriorFinite(sma20, selectedCloseIndex, 5).value;
  const sma50Prev = closestPriorFinite(sma50, selectedCloseIndex, 10).value;
  const sma20Slope = Number.isFinite(sma20Value) && Number.isFinite(sma20Prev) ? sma20Value - sma20Prev : null;
  const sma50Slope = Number.isFinite(sma50Value) && Number.isFinite(sma50Prev) ? sma50Value - sma50Prev : null;
  const distanceFrom8SmaPercent = Number.isFinite(sma8Value) ? pct(selected.close - sma8Value, sma8Value) : null;
  const distanceFrom20SmaPercent = Number.isFinite(sma20Value) ? pct(selected.close - sma20Value, sma20Value) : null;
  const distanceFrom50SmaPercent = Number.isFinite(sma50Value) ? pct(selected.close - sma50Value, sma50Value) : null;
  const sma8Above20 = Number.isFinite(sma8Value) && Number.isFinite(sma20Value) ? sma8Value > sma20Value : null;

  const prevHigh = previous?.high ?? null;
  const prevLow = previous?.low ?? null;
  const higherHigh = previous ? selected.high > previous.high : null;
  const higherLow = previous ? selected.low > previous.low : null;
  const lowerHigh = previous ? selected.high < previous.high : null;
  const lowerLow = previous ? selected.low < previous.low : null;
  const insidePriorRange = previous ? selected.high <= previous.high && selected.low >= previous.low : null;
  const closeAbovePrevHigh = previous ? selected.close > previous.high : null;
  const closeBelowPrevLow = previous ? selected.close < previous.low : null;

  const volumeVsAveragePercent = averageVolume ? pct(selected.volume - averageVolume, averageVolume) : null;
  const rangeVsAveragePercent = averageRange ? pct(range - averageRange, averageRange) : null;

  const reasons = [];
  const cautionFlags = [];
  let score = 0;

  if (Number.isFinite(closeLocation)) {
    if (closeLocation >= 0.8) {
      score += 20;
      reasons.push('The candle closed near its high.');
    } else if (closeLocation >= 0.6) {
      score += 10;
      reasons.push('The candle closed in the upper half of the range.');
    } else if (closeLocation <= 0.2) {
      score -= 20;
      reasons.push('The candle closed near its low.');
    } else if (closeLocation <= 0.4) {
      score -= 10;
      reasons.push('The candle closed in the lower half of the range.');
    } else {
      reasons.push('The candle closed near the middle of the range.');
    }
  }

  if (direction === 'bullish') {
    score += 10;
    reasons.push('The candle finished higher than it opened.');
  } else {
    score -= 10;
    reasons.push('The candle finished lower than it opened.');
  }

  if (Number.isFinite(bodyPercentOfRange)) {
    if (direction === 'bullish' && bodyPercentOfRange >= 50) {
      score += 10;
      reasons.push('The candle body made up at least half of the range.');
    } else if (direction === 'bearish' && bodyPercentOfRange >= 50) {
      score -= 10;
      reasons.push('The bearish body made up at least half of the range.');
    }
  }

  if (closeAbovePrevHigh) {
    score += 15;
    reasons.push('The close finished above the prior candle high.');
  }
  if (closeBelowPrevLow) {
    score -= 15;
    reasons.push('The close finished below the prior candle low.');
  }

  if (Number.isFinite(sma20Value)) {
    if (selected.close > sma20Value) {
      score += 10;
      reasons.push('Price closed above the 20-period moving average.');
    } else {
      score -= 10;
      reasons.push('Price closed below the 20-period moving average.');
    }
  }
  if (sma8Above20 === true) {
    score += 10;
    reasons.push('The 8-period moving average is above the 20-period moving average.');
  } else if (sma8Above20 === false) {
    score -= 10;
    reasons.push('The 8-period moving average is below the 20-period moving average.');
  }
  if (Number.isFinite(sma50Value)) {
    if (selected.close > sma50Value) {
      score += 10;
      reasons.push('Price closed above the 50-period moving average.');
    } else {
      score -= 10;
      reasons.push('Price closed below the 50-period moving average.');
    }
  }
  if (Number.isFinite(sma20Slope)) {
    if (sma20Slope > 0) {
      score += 5;
      reasons.push('The 20-period moving average is rising.');
    } else if (sma20Slope < 0) {
      score -= 5;
      reasons.push('The 20-period moving average is falling.');
    }
  }

  if (higherHigh && higherLow) {
    score += 10;
    reasons.push('The candle made a higher high and a higher low versus the prior candle.');
  }
  if (lowerHigh && lowerLow) {
    score -= 10;
    reasons.push('The candle made a lower high and a lower low versus the prior candle.');
  }

  if (Number.isFinite(volumeVsAveragePercent)) {
    if (volumeVsAveragePercent >= 20 && direction === 'bullish') {
      score += 8;
      reasons.push('Volume was above recent average on a bullish candle.');
    } else if (volumeVsAveragePercent >= 20 && direction === 'bearish') {
      score -= 8;
      reasons.push('Volume was above recent average on a bearish candle.');
    } else if (volumeVsAveragePercent <= -20) {
      reasons.push('Volume was below recent average.');
    }
  }

  if (Number.isFinite(gapPercent) && Math.abs(gapPercent) > 0.5) {
    if (gapPercent > 0 && closeLocation != null && closeLocation < 0.4) {
      score -= 10;
      cautionFlags.push('Gap up faded into the close');
    } else if (gapPercent < 0 && closeLocation != null && closeLocation > 0.6) {
      score += 5;
      reasons.push('The candle gapped down but recovered strongly.');
    }
  }

  if (Number.isFinite(upperWickPercentOfRange) && upperWickPercentOfRange >= 35) {
    score -= 10;
    cautionFlags.push('Long upper wick signals rejection from highs');
  }
  if (Number.isFinite(lowerWickPercentOfRange) && lowerWickPercentOfRange >= 35 && direction === 'bullish') {
    score += 8;
    reasons.push('A long lower wick showed dip buying support.');
  }
  if (Number.isFinite(rangeVsAveragePercent) && rangeVsAveragePercent >= 50) {
    cautionFlags.push('Range expanded sharply versus recent average');
  }
  if (Number.isFinite(distanceFrom20SmaPercent) && Math.abs(distanceFrom20SmaPercent) >= 4) {
    cautionFlags.push('Price is extended from the 20-period moving average');
  }
  if (Number.isFinite(distanceFrom50SmaPercent) && Math.abs(distanceFrom50SmaPercent) >= 7) {
    cautionFlags.push('Price is extended from the 50-period moving average');
  }
  if (insidePriorRange) {
    reasons.push('The candle remained inside the prior candle range.');
  }

  const scoreAfterCore = clamp(Math.round(score), -100, 100);
  const label = classifyScore(scoreAfterCore, cautionFlags);
  const bias = formatBias(scoreAfterCore);
  const riskLevel = buildRiskLevel(scoreAfterCore, cautionFlags);
  const confidence = clamp(
    Math.round(50 + Math.min(35, Math.abs(scoreAfterCore) * 0.45) - Math.min(15, cautionFlags.length * 5)),
    10,
    95,
  );

  const summaryPieces = [
    `${symbol} ${period === 'week' ? 'weekly' : period === 'month' ? 'monthly' : 'daily'} candle: ${label.replace('-', ' ')}`,
    `score ${scoreAfterCore >= 0 ? '+' : ''}${scoreAfterCore}`,
  ];
  if (cautionFlags.length) {
    summaryPieces.push(`${cautionFlags.length} caution flag${cautionFlags.length === 1 ? '' : 's'}`);
  }

  return {
    symbol,
    period,
    targetHorizon: period === 'week' ? 'next_week' : period === 'month' ? 'next_month' : 'next_day',
    selected,
    previous,
    series: contextCandles,
    metrics: {
      range: round(range, 2),
      body: round(body, 2),
      upperWick: round(upperWick, 2),
      lowerWick: round(lowerWick, 2),
      closeLocation: round(closeLocation, 4),
      bodyPercentOfRange: round(bodyPercentOfRange, 1),
      upperWickPercentOfRange: round(upperWickPercentOfRange, 1),
      lowerWickPercentOfRange: round(lowerWickPercentOfRange, 1),
      weeklyChangePercent: round(weeklyChangePercent, 2),
      changeFromPreviousClosePercent: round(changeFromPreviousClosePercent, 2),
      gapPercent: round(gapPercent, 2),
      volumeVsAveragePercent: round(volumeVsAveragePercent, 1),
      rangeVsAveragePercent: round(rangeVsAveragePercent, 1),
      distanceFrom8SmaPercent: round(distanceFrom8SmaPercent, 2),
      distanceFrom20SmaPercent: round(distanceFrom20SmaPercent, 2),
      distanceFrom50SmaPercent: round(distanceFrom50SmaPercent, 2),
      sma8: round(sma8Value, 2),
      sma20: round(sma20Value, 2),
      sma50: round(sma50Value, 2),
      sma200: round(sma200Value, 2),
      sma8Above20,
      sma20Slope: round(sma20Slope, 4),
      sma50Slope: round(sma50Slope, 4),
      higherHigh,
      higherLow,
      lowerHigh,
      lowerLow,
      closeAbovePrevHigh,
      closeBelowPrevLow,
    },
    regime: {
      score: scoreAfterCore,
      label,
      bias,
      confidence,
      riskLevel,
    },
    reasons: reasons.slice(0, 8),
    cautionFlags: [...new Set(cautionFlags)].slice(0, 8),
    summary: summaryPieces.join('; '),
  };
}



function buildInvestingProfile(analysis) {
  const metrics = analysis.metrics;
  const score = analysis.regime.score;
  const longTermUptrend = Number.isFinite(metrics.sma50) && Number.isFinite(metrics.sma200) ? metrics.sma50 > metrics.sma200 : null;
  const above50 = Number.isFinite(metrics.sma50) ? analysis.selected.close > metrics.sma50 : null;
  const above200 = Number.isFinite(metrics.sma200) ? analysis.selected.close > metrics.sma200 : null;
  const extended = Number.isFinite(metrics.distanceFrom50SmaPercent) && Math.abs(metrics.distanceFrom50SmaPercent) >= 7;

  let setupScore = 0;
  if (above200 === true) setupScore += 25;
  if (above50 === true) setupScore += 20;
  if (longTermUptrend === true) setupScore += 20;
  if (Number.isFinite(metrics.sma50Slope) && metrics.sma50Slope > 0) setupScore += 15;
  if (score >= 25) setupScore += 10;
  if (extended) setupScore -= 15;
  if (analysis.regime.riskLevel === 'elevated') setupScore -= 10;
  setupScore = clamp(setupScore, -100, 100);

  const setupQuality = setupScore >= 65 ? 'constructive accumulation backdrop'
    : setupScore >= 35 ? 'acceptable long-term backdrop'
    : setupScore <= -35 ? 'defensive / wait for stabilization'
    : 'mixed long-term backdrop';
  const posture = setupScore >= 50 ? 'accumulate / hold bias'
    : setupScore >= 15 ? 'hold / selective add bias'
    : setupScore <= -35 ? 'capital preservation bias'
    : 'neutral allocation review';

  return {
    name: 'Investing',
    horizon: 'months-to-years allocation context',
    posture,
    setupQuality,
    setupScore,
    longRead: setupScore >= 35
      ? 'Long-term trend evidence is constructive enough for hold or staged accumulation review.'
      : 'Long-term evidence is mixed; prefer patience, rebalance discipline, and cash reserve awareness.',
    shortRead: 'Short-term candle weakness should not override the long-term plan unless it changes allocation or drawdown rules.',
    confirmationTrigger: above50 === true ? 'Maintain constructive posture while price holds above key long-term averages.' : 'Reclaiming the 50 SMA would improve the long-term technical backdrop.',
    invalidationCue: above200 === false ? 'Below the 200 SMA; avoid treating this as a routine accumulation signal without broader review.' : 'A loss of the 200 SMA would trigger a defensive allocation review.',
    checklist: [
      above50 === true ? 'Price is above the 50 SMA.' : 'Price is not above the 50 SMA.',
      above200 === true ? 'Price is above the 200 SMA.' : above200 === false ? 'Price is below the 200 SMA.' : '200 SMA context is unavailable.',
      longTermUptrend === true ? '50 SMA is above the 200 SMA.' : longTermUptrend === false ? '50 SMA is not above the 200 SMA.' : 'Long-term trend stack is unavailable.',
      extended ? 'Price is extended from the 50 SMA; avoid chasing lump-sum adds.' : 'Price is not materially extended from the 50 SMA.',
      'Manager should compare this posture against target allocation, cash reserves, and FI plan before moving capital.',
    ],
    notes: [
      'Investing profile is for allocation posture and review cadence, not day-trade timing.',
      'It does not recommend securities, tax actions, or personalized financial advice.',
    ],
  };
}

function buildDayTradingProfile(analysis) {
  const metrics = analysis.metrics;
  const score = analysis.regime.score;
  const openingStrength = score >= 25 && metrics.closeAbovePrevHigh === true;
  const openingWeakness = score <= -25 && metrics.closeBelowPrevLow === true;
  const chopRisk = metrics.higherHigh !== true && metrics.lowerLow !== true && metrics.closeAbovePrevHigh !== true && metrics.closeBelowPrevLow !== true;
  const rangeExpansion = Number.isFinite(metrics.rangeVsAveragePercent) && metrics.rangeVsAveragePercent >= 30;
  const rejectionRisk = Number.isFinite(metrics.upperWickPercentOfRange) && metrics.upperWickPercentOfRange >= 35;
  const dipBuyerEvidence = Number.isFinite(metrics.lowerWickPercentOfRange) && metrics.lowerWickPercentOfRange >= 35 && analysis.selected.close >= analysis.selected.open;

  let setupScore = 0;
  if (openingStrength) setupScore += 30;
  if (openingWeakness) setupScore -= 30;
  if (metrics.sma8Above20 === true) setupScore += 12;
  if (metrics.sma8Above20 === false) setupScore -= 12;
  if (Number.isFinite(metrics.closeLocation) && metrics.closeLocation >= 0.7) setupScore += 15;
  if (Number.isFinite(metrics.closeLocation) && metrics.closeLocation <= 0.3) setupScore -= 15;
  if (rangeExpansion) setupScore += 10;
  if (rejectionRisk) setupScore -= 12;
  if (dipBuyerEvidence) setupScore += 8;
  if (chopRisk) setupScore -= 18;
  setupScore = clamp(setupScore, -100, 100);

  const setupQuality = setupScore >= 55 ? 'favorable 0DTE environment watch'
    : setupScore >= 25 ? 'selective 0DTE environment'
    : setupScore <= -35 ? 'avoid long-biased 0DTE / defensive read'
    : 'choppy or unconfirmed 0DTE environment';
  const posture = setupScore >= 35 ? 'opening-session long-bias watch'
    : setupScore <= -35 ? 'opening-session bearish/defensive watch'
    : 'wait-for-confirmation / avoid chop';

  return {
    name: 'SPX 0DTE Opening Session',
    horizon: 'first 30–60 minutes intraday context',
    posture,
    setupQuality,
    setupScore,
    longRead: setupScore >= 35
      ? 'Opening evidence favors a long-biased JDub-style 0DTE watch only if price holds confirmation levels.'
      : 'Do not force a long 0DTE setup; wait for clean opening-range/VWAP confirmation.',
    shortRead: setupScore <= -35
      ? 'Weak opening evidence supports bearish or defensive intraday scenarios if confirmed by price action.'
      : 'Bearish 0DTE evidence is not dominant from this completed candle alone.',
    confirmationTrigger: metrics.closeAbovePrevHigh
      ? 'Use prior-high hold / opening-range hold as the follow-through checkpoint.'
      : 'A clean break-and-hold above the prior candle high would improve the 0DTE setup.',
    invalidationCue: metrics.closeBelowPrevLow
      ? 'Below prior low; long-biased 0DTE ideas need a reset/reclaim before consideration.'
      : 'Loss of the prior candle low or failed opening-range breakout weakens the setup.',
    checklist: [
      openingStrength ? 'Opening candle closed above prior high.' : 'Opening candle has not confirmed above prior high.',
      chopRisk ? 'Structure is range-bound/choppy; reduce or avoid 0DTE exposure.' : 'Structure has directional evidence.',
      rangeExpansion ? 'Range expanded enough to support movement.' : 'Range expansion is limited; premium decay/chop risk may be higher.',
      rejectionRisk ? 'Long upper wick warns of rejection from highs.' : 'No major upper-wick rejection flag.',
      'Apply hard day-trading guardrails: max daily loss, max trades, no revenge trades, and profit-protection rules.',
    ],
    notes: [
      'This profile is built for SPX 0DTE opening-session context and the user’s JDub first-half-hour workflow.',
      'It is an environment/readiness checklist, not a recommendation to enter an options trade.',
    ],
  };
}

function buildFinancialManagerProfile(analysis) {
  const metrics = analysis.metrics;
  const activeRiskFlags = analysis.cautionFlags.length;
  const activeBias = analysis.regime.bias;
  const extended = [metrics.distanceFrom20SmaPercent, metrics.distanceFrom50SmaPercent]
    .filter(Number.isFinite)
    .some((value) => Math.abs(value) >= 4);

  let setupScore = 50;
  if (analysis.regime.riskLevel === 'elevated') setupScore -= 15;
  if (activeRiskFlags >= 2) setupScore -= 15;
  if (extended) setupScore -= 10;
  if (Math.abs(analysis.regime.score) >= 60) setupScore -= 5;
  if (activeBias === 'neutral') setupScore += 5;
  setupScore = clamp(setupScore, -100, 100);

  const setupQuality = setupScore >= 55 ? 'risk budget normal'
    : setupScore >= 30 ? 'risk budget cautious'
    : 'risk budget defensive';
  const posture = setupScore >= 55 ? 'allow profile-specific activity within limits'
    : setupScore >= 30 ? 'tighten sizing and require confirmation'
    : 'protect capital / reduce discretionary risk';

  return {
    name: 'Financial Manager',
    horizon: 'cross-strategy capital and risk oversight',
    posture,
    setupQuality,
    setupScore,
    longRead: 'Oversees whether investing, swing trading, and day trading are staying in their own lanes and serving the larger FI plan.',
    shortRead: 'Active trading signals should not override capital bucket limits, cash reserves, or drawdown rules.',
    confirmationTrigger: 'Permit new risk only when the relevant arm has confirmation and total risk budget remains within limits.',
    invalidationCue: 'Pause or reduce active risk after rule breaks, max-loss events, correlated overexposure, or elevated caution flags.',
    checklist: [
      'Investing capital remains protected from day-trading losses.',
      'Swing trading capital is sized separately from long-term allocation.',
      'SPX 0DTE capital has hard daily and weekly drawdown limits.',
      activeRiskFlags ? `${activeRiskFlags} active caution flag(s) require sizing discipline.` : 'No major candle-level caution flags from this analysis.',
      'Profits from high-risk arms can be swept upward into cash/investing after review.',
    ],
    notes: [
      'Manager profile coordinates buckets and risk; it does not generate individual trade recommendations.',
      'Use this for weekly/monthly review and before increasing any active-trading allocation.',
    ],
  };
}

function buildSwingTradingProfile(analysis) {
  const metrics = analysis.metrics;
  const score = analysis.regime.score;
  const trendAligned = metrics.sma8Above20 === true && Number.isFinite(metrics.sma20Slope) && metrics.sma20Slope > 0;
  const counterTrend = metrics.sma8Above20 === false && Number.isFinite(metrics.sma20Slope) && metrics.sma20Slope < 0;
  const constructiveCandle = score >= 25 && metrics.closeAbovePrevHigh === true;
  const weakCandle = score <= -25 && metrics.closeBelowPrevLow === true;
  const extendedFromMean = Number.isFinite(metrics.distanceFrom20SmaPercent) && Math.abs(metrics.distanceFrom20SmaPercent) >= 4;
  const expandingRange = Number.isFinite(metrics.rangeVsAveragePercent) && metrics.rangeVsAveragePercent >= 30;
  const volumeConfirmation = Number.isFinite(metrics.volumeVsAveragePercent) && metrics.volumeVsAveragePercent >= 10;

  let setupScore = 0;
  if (trendAligned) setupScore += 25;
  if (constructiveCandle) setupScore += 20;
  if (metrics.higherHigh && metrics.higherLow) setupScore += 15;
  if (metrics.closeAbovePrevHigh) setupScore += 15;
  if (volumeConfirmation) setupScore += 10;
  if (Number.isFinite(metrics.closeLocation) && metrics.closeLocation >= 0.65) setupScore += 10;
  if (extendedFromMean) setupScore -= 15;
  if (analysis.cautionFlags.length) setupScore -= Math.min(20, analysis.cautionFlags.length * 8);
  if (counterTrend) setupScore -= 20;
  if (weakCandle) setupScore -= 20;
  setupScore = clamp(setupScore, -100, 100);

  const setupQuality = setupScore >= 65 ? 'high-conviction watchlist'
    : setupScore >= 35 ? 'constructive watchlist'
    : setupScore <= -45 ? 'avoid long-biased swing setup'
    : 'neutral / wait for confirmation';

  const posture = setupScore >= 35 ? 'long-biased swing watch'
    : setupScore <= -35 ? 'defensive / bearish swing watch'
    : 'neutral swing watch';

  const checklist = [
    trendAligned ? '8 SMA is above a rising 20 SMA.' : 'Trend stack is not fully aligned for a clean long swing.',
    metrics.closeAbovePrevHigh ? 'Close cleared the prior candle high.' : 'No close above the prior candle high yet.',
    metrics.higherHigh && metrics.higherLow ? 'Structure printed a higher high and higher low.' : 'Structure did not confirm higher-high/higher-low continuation.',
    volumeConfirmation ? 'Volume expanded versus the recent average.' : 'Volume confirmation is limited.',
    extendedFromMean ? 'Price is extended from the 20 SMA; pullback risk is elevated.' : 'Price is not materially extended from the 20 SMA.',
  ];

  return {
    name: 'Swing Trading',
    horizon: analysis.period === 'day' ? 'multi-day swing context' : analysis.period === 'week' ? '1–6 week swing context' : 'multi-week / position-swing context',
    posture,
    setupQuality,
    setupScore,
    longRead: setupScore >= 35
      ? 'Constructive for a long-biased swing watch if follow-through confirms.'
      : 'Not a clean long-biased swing setup yet; wait for stronger trend, structure, or volume confirmation.',
    shortRead: setupScore <= -35
      ? 'Weak enough to keep bearish or defensive swing scenarios on watch.'
      : 'Bearish swing evidence is not dominant from this completed candle alone.',
    confirmationTrigger: metrics.closeAbovePrevHigh
      ? 'Look for follow-through holding above the prior candle high.'
      : 'A close above the prior candle high would improve swing confirmation.',
    invalidationCue: metrics.closeBelowPrevLow
      ? 'The candle already closed below the prior low, so long-biased setups need reset confirmation.'
      : 'A close back below the prior candle low would weaken the swing setup.',
    checklist,
    notes: [
      'Profile is deterministic and based only on completed OHLCV candles plus moving averages.',
      'It is a watchlist/readiness profile, not a trade recommendation or option strategy.',
    ],
  };
}

function buildProfile(analysis, profile) {
  if (profile === 'investing') return buildInvestingProfile(analysis);
  if (profile === 'swing') return buildSwingTradingProfile(analysis);
  if (profile === 'day') return buildDayTradingProfile(analysis);
  if (profile === 'manager') return buildFinancialManagerProfile(analysis);
  return buildSwingTradingProfile(analysis);
}

export function buildApiResponse({ symbol, period, dailyCandles, profile = 'swing' }) {
  const analysis = analyzePeriodCandles({ symbol, period, dailyCandles });
  const profileView = buildProfile(analysis, profile);
  return {
    symbol: analysis.symbol,
    analysisPeriod: analysis.period,
    targetHorizon: analysis.targetHorizon,
    periodStart: analysis.selected.periodStart,
    periodEnd: analysis.selected.periodEnd,
    candle: {
      open: analysis.selected.open,
      high: analysis.selected.high,
      low: analysis.selected.low,
      close: analysis.selected.close,
      volume: analysis.selected.volume,
    },
    regime: analysis.regime,
    reasons: analysis.reasons,
    cautionFlags: analysis.cautionFlags,
    stats: analysis.metrics,
    summary: analysis.summary,
    profile: profileView,
    series: analysis.series,
  };
}
