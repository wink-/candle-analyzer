import { mapPeriodToYahooConfig, normalizeYahooDailyData } from './analysis.js';

export function yahooUrl(symbol, period) {
  const { range, interval } = mapPeriodToYahooConfig(period);
  const params = new URLSearchParams({
    range,
    interval,
    includePrePost: 'false',
    events: 'div,splits',
    includeAdjustedClose: 'true',
  });
  return `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?${params.toString()}`;
}

export async function fetchChart(symbol, period) {
  const url = yahooUrl(symbol, period);
  const response = await fetch(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 CandleAnalyzer/0.1',
      accept: 'application/json,text/plain,*/*',
      referer: 'https://finance.yahoo.com/',
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Yahoo Finance request failed (${response.status}): ${body.slice(0, 200)}`);
  }

  const payload = await response.json();
  const chartResult = payload?.chart?.result?.[0];
  if (!chartResult) {
    const error = payload?.chart?.error?.description ?? 'unknown error';
    throw new Error(`Yahoo Finance returned no chart data: ${error}`);
  }

  const candles = normalizeYahooDailyData(chartResult);
  if (candles.length < 2) {
    throw new Error(`Not enough daily candles returned for ${symbol}`);
  }
  return candles;
}
