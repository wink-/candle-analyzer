import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyManagerPosture,
  classifyRiskBudget,
  classifyWatchlistReadiness,
  summarizeOptionAvailability,
} from '../shared/market-review.js';

const bullish = {
  symbol: 'SPY',
  regime: { label: 'bullish', score: 48, riskLevel: 'normal', bias: 'bullish' },
  cautionFlags: [],
  profile: { setupScore: 62, setupQuality: 'constructive watchlist', posture: 'long-biased swing watch' },
  summary: 'SPY weekly candle: bullish; score +48',
};

const cautionary = {
  symbol: 'SOXL',
  regime: { label: 'cautionary', score: 40, riskLevel: 'elevated', bias: 'bullish' },
  cautionFlags: ['Price is extended from the 20-period moving average', 'Long upper wick signals rejection from highs'],
  profile: { setupScore: 30, setupQuality: 'neutral / wait for confirmation', posture: 'neutral swing watch' },
  summary: 'SOXL weekly candle: cautionary; score +40; 2 caution flags',
};

const bearish = {
  symbol: 'TLT',
  regime: { label: 'bearish', score: -45, riskLevel: 'elevated', bias: 'bearish' },
  cautionFlags: ['Close below prior low'],
  profile: { setupScore: -45, setupQuality: 'avoid long-biased swing setup', posture: 'defensive / bearish swing watch' },
  summary: 'TLT weekly candle: bearish; score -45',
};

test('classifyManagerPosture separates normal, cautious, and defensive regimes', () => {
  assert.equal(classifyManagerPosture([bullish, { ...bullish, symbol: 'QQQ' }]).posture, 'normal');
  assert.equal(classifyManagerPosture([bullish, cautionary, bearish]).posture, 'cautious');
  assert.equal(classifyManagerPosture([bearish, { ...bearish, symbol: 'IWM' }, cautionary]).posture, 'defensive');
});

test('classifyRiskBudget maps manager posture to separated profile budgets', () => {
  assert.deepEqual(classifyRiskBudget('normal'), {
    investing: 'normal',
    swing: 'normal',
    dayTrading: 'normal',
    incomeWheel: 'normal_review',
  });
  assert.deepEqual(classifyRiskBudget('defensive'), {
    investing: 'pause_new_risk',
    swing: 'pause',
    dayTrading: 'pause_or_paper_only',
    incomeWheel: 'pause',
  });
});

test('classifyWatchlistReadiness uses candle quality and options availability without recommending trades', () => {
  const ready = classifyWatchlistReadiness(bullish, { hasExpirations: true });
  assert.equal(ready.readiness, 'worth manual review');
  assert.match(ready.reason, /manual review/i);
  assert.doesNotMatch(ready.reason, /buy|sell|enter/i);

  const selective = classifyWatchlistReadiness(cautionary, { hasExpirations: true });
  assert.equal(selective.readiness, 'selective only');

  const deferred = classifyWatchlistReadiness(bearish, { hasExpirations: false });
  assert.equal(deferred.readiness, 'defer');
});

test('summarizeOptionAvailability reduces expiration-chain data to simple context', () => {
  const summary = summarizeOptionAvailability('MU', { expirationList: [{ expirationDate: '2026-06-19' }] });
  assert.equal(summary.symbol, 'MU');
  assert.equal(summary.hasExpirations, true);
  assert.match(summary.context, /expirations available/i);

  const none = summarizeOptionAvailability('XYZ', { expirationList: [] });
  assert.equal(none.hasExpirations, false);
});
