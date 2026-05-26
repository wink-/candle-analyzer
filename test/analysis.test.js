import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePeriodCandles, buildApiResponse, buildCandleFromBars, groupDailyCandles } from '../shared/analysis.js';

function daily(timestamp, open, high, low, close, volume = 1000) {
  return { timestamp, dateKey: new Date(`${timestamp}000`).toISOString().slice(0, 10), open, high, low, close, volume };
}

test('buildCandleFromBars aggregates OHLC and volume', () => {
  const candle = buildCandleFromBars(
    [
      { open: 10, high: 12, low: 9, close: 11, volume: 100 },
      { open: 11, high: 13, low: 10, close: 12, volume: 150 },
    ],
    { periodKey: '2026-05-11' },
  );

  assert.equal(candle.open, 10);
  assert.equal(candle.high, 13);
  assert.equal(candle.low, 9);
  assert.equal(candle.close, 12);
  assert.equal(candle.volume, 250);
});

test('groupDailyCandles groups weekly candles', () => {
  const candles = [
    { dateKey: '2026-05-11', open: 10, high: 12, low: 9, close: 11, volume: 100 },
    { dateKey: '2026-05-12', open: 11, high: 13, low: 10, close: 12, volume: 100 },
    { dateKey: '2026-05-19', open: 12, high: 14, low: 11, close: 13, volume: 100 },
  ];
  const grouped = groupDailyCandles(candles, 'week');
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].open, 10);
  assert.equal(grouped[0].close, 12);
  assert.equal(grouped[1].open, 12);
  assert.equal(grouped[1].close, 13);
});

test('analyzePeriodCandles classifies a strong bullish candle', () => {
  const candles = [];
  let day = Date.UTC(2026, 0, 5);
  let price = 100;
  for (let i = 0; i < 30; i += 1) {
    const open = price;
    const close = i === 28 ? 120 : price + 0.5;
    const high = Math.max(open, close) + 0.4;
    const low = Math.min(open, close) - 0.4;
    candles.push({
      timestamp: Math.floor(day / 1000),
      dateKey: new Date(day).toISOString().slice(0, 10),
      open,
      high,
      low,
      close,
      volume: 1000 + i * 10,
    });
    price = close;
    day += 24 * 60 * 60 * 1000;
  }

  const analysis = analyzePeriodCandles({ symbol: 'SPY', period: 'day', dailyCandles: candles });
  assert.equal(analysis.symbol, 'SPY');
  assert.equal(analysis.regime.label, 'bullish');
  assert.ok(analysis.regime.score > 0);
  assert.ok(analysis.reasons.length > 0);
});

test('analyzePeriodCandles includes 8 over 20 moving-average trend metric', () => {
  const candles = [];
  let day = Date.UTC(2026, 0, 5);
  for (let i = 0; i < 30; i += 1) {
    const close = 100 + i;
    candles.push({
      timestamp: Math.floor(day / 1000),
      dateKey: new Date(day).toISOString().slice(0, 10),
      open: close - 0.5,
      high: close + 0.5,
      low: close - 1,
      close,
      volume: 1000,
    });
    day += 24 * 60 * 60 * 1000;
  }

  const analysis = analyzePeriodCandles({ symbol: 'SPY', period: 'day', dailyCandles: candles });
  assert.equal(analysis.metrics.sma8Above20, true);
  assert.ok(analysis.metrics.sma8 > analysis.metrics.sma20);
  assert.match(analysis.reasons.join(' '), /8-period moving average is above the 20-period moving average/);
});

test('buildApiResponse includes swing trading profile by default', () => {
  const candles = [];
  let day = Date.UTC(2026, 0, 5);
  for (let i = 0; i < 35; i += 1) {
    const close = 100 + i;
    candles.push({
      timestamp: Math.floor(day / 1000),
      dateKey: new Date(day).toISOString().slice(0, 10),
      open: close - 0.5,
      high: close + 0.8,
      low: close - 1,
      close,
      volume: i === 33 ? 1500 : 1000,
    });
    day += 24 * 60 * 60 * 1000;
  }

  const response = buildApiResponse({ symbol: 'SPY', period: 'day', dailyCandles: candles });
  assert.equal(response.profile.name, 'Swing Trading');
  assert.equal(typeof response.profile.setupScore, 'number');
  assert.ok(response.profile.checklist.length >= 5);
  assert.match(response.profile.notes.join(' '), /not a trade recommendation/);
});

test('buildApiResponse supports the full financial profile set', () => {
  const candles = [];
  let day = Date.UTC(2026, 0, 5);
  for (let i = 0; i < 260; i += 1) {
    const close = 100 + i * 0.4;
    candles.push({
      timestamp: Math.floor(day / 1000),
      dateKey: new Date(day).toISOString().slice(0, 10),
      open: close - 0.3,
      high: close + 0.9,
      low: close - 0.8,
      close,
      volume: 1000 + i,
    });
    day += 24 * 60 * 60 * 1000;
  }

  const profiles = [
    ['investing', 'Investing'],
    ['swing', 'Swing Trading'],
    ['day', 'SPX 0DTE Opening Session'],
    ['manager', 'Financial Manager'],
  ];

  for (const [profile, name] of profiles) {
    const response = buildApiResponse({ symbol: 'SPY', period: 'day', dailyCandles: candles, profile });
    assert.equal(response.profile.name, name);
    assert.equal(typeof response.profile.setupScore, 'number');
    assert.ok(response.profile.checklist.length >= 5);
    assert.ok(response.profile.posture.length > 0);
  }
});
