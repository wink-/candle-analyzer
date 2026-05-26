import { useEffect, useMemo, useState } from 'react';
import './styles.css';
import { formatNumber, formatPercent } from '../shared/analysis.js';

const PERIOD_OPTIONS = [
  { value: 'day', label: 'Previous completed trading day' },
  { value: 'week', label: 'Previous completed week' },
  { value: 'month', label: 'Previous completed month' },
];

const PROFILE_OPTIONS = [
  { value: 'manager', label: 'Financial manager' },
  { value: 'investing', label: 'Investing' },
  { value: 'swing', label: 'Swing trading' },
  { value: 'day', label: 'SPX 0DTE opening session' },
];

function CandleChart({ candles, selectedPeriodEnd }) {
  const width = 900;
  const height = 280;
  const paddingX = 28;
  const paddingY = 24;

  const metrics = useMemo(() => {
    if (!candles?.length) return null;
    const highs = candles.map((candle) => candle.high);
    const lows = candles.map((candle) => candle.low);
    const max = Math.max(...highs);
    const min = Math.min(...lows);
    const range = max - min || 1;
    return { max, min, range };
  }, [candles]);

  if (!candles?.length || !metrics) {
    return <div className="chart-empty">No chart data available.</div>;
  }

  const candleWidth = Math.max(10, (width - paddingX * 2) / candles.length * 0.55);
  const step = (width - paddingX * 2) / candles.length;

  const yFor = (price) => height - paddingY - ((price - metrics.min) / metrics.range) * (height - paddingY * 2);
  const xFor = (index) => paddingX + step * index + step / 2;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Candle chart">
      <defs>
        <linearGradient id="chartBackground" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#101827" />
          <stop offset="100%" stopColor="#0b1220" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width={width} height={height} rx="18" fill="url(#chartBackground)" />
      {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
        const y = paddingY + fraction * (height - paddingY * 2);
        return <line key={fraction} x1={paddingX} x2={width - paddingX} y1={y} y2={y} stroke="#1f2a44" strokeDasharray="4 6" />;
      })}
      <text x={paddingX} y={16} className="chart-caption">Recent grouped candles</text>
      <text x={width - paddingX} y={16} textAnchor="end" className="chart-caption">Selected candle highlighted</text>
      {candles.map((candle, index) => {
        const isSelected = candle.periodEnd === selectedPeriodEnd;
        const bullish = candle.close >= candle.open;
        const top = yFor(Math.max(candle.open, candle.close));
        const bottom = yFor(Math.min(candle.open, candle.close));
        const wickTop = yFor(candle.high);
        const wickBottom = yFor(candle.low);
        const x = xFor(index);
        const bodyHeight = Math.max(2, bottom - top);
        const bodyX = x - candleWidth / 2;
        const bodyY = top;
        const color = bullish ? '#22c55e' : '#ef4444';
        return (
          <g key={candle.periodEnd} opacity={isSelected ? 1 : 0.75}>
            <line x1={x} x2={x} y1={wickTop} y2={wickBottom} stroke={color} strokeWidth={2} />
            <rect
              x={bodyX}
              y={bodyY}
              width={candleWidth}
              height={bodyHeight}
              rx="2"
              fill={color}
              stroke={isSelected ? '#f8fafc' : color}
              strokeWidth={isSelected ? 2 : 1}
            />
            {isSelected ? <circle cx={x} cy={bodyY} r={3} fill="#f8fafc" /> : null}
          </g>
        );
      })}
      <text x={paddingX} y={height - 8} className="chart-label">{candles[0].periodStart}</text>
      <text x={width - paddingX} y={height - 8} textAnchor="end" className="chart-label">{candles[candles.length - 1].periodEnd}</text>
    </svg>
  );
}

function Metric({ label, value }) {
  return (
    <div className="metric">
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
    </div>
  );
}


function CandleBreakdown({ data }) {
  const stats = data?.stats ?? {};
  const candle = data?.candle;
  if (!data || !candle) return null;

  const bullish = candle.close >= candle.open;
  const colorClass = bullish ? 'bullish' : 'bearish';
  const bodyTop = Math.max(candle.open, candle.close);
  const bodyBottom = Math.min(candle.open, candle.close);
  const range = stats.range || Math.max(1, candle.high - candle.low);
  const chartHeight = 360;
  const pad = 26;
  const usable = chartHeight - pad * 2;
  const yFor = (price) => pad + ((candle.high - price) / range) * usable;
  const wickX = 92;
  const bodyWidth = 58;
  const bodyX = wickX - bodyWidth / 2;
  const bodyY = yFor(bodyTop);
  const bodyHeight = Math.max(5, yFor(bodyBottom) - bodyY);
  const sentiment = Math.max(0, Math.min(100, 50 + data.regime.score / 2));
  const sentimentLabel = sentiment >= 55 ? 'Bullish' : sentiment <= 45 ? 'Bearish' : 'Neutral';
  const segmentStyle = (percent) => ({ flexBasis: `${Math.max(2, Number(percent) || 0)}%` });

  const components = [
    {
      name: 'Upper Wick',
      value: stats.upperWick,
      percent: stats.upperWickPercentOfRange,
      bias: bullish ? 'seller rejection above the body' : 'failed push above the open',
      tone: 'bearish',
    },
    {
      name: 'Body',
      value: stats.body,
      percent: stats.bodyPercentOfRange,
      bias: bullish ? 'buyers controlled the candle body' : 'sellers controlled the candle body',
      tone: bullish ? 'bullish' : 'bearish',
    },
    {
      name: 'Lower Wick',
      value: stats.lowerWick,
      percent: stats.lowerWickPercentOfRange,
      bias: bullish ? 'buyers defended the lows' : 'intraperiod buying from the lows',
      tone: 'bullish',
    },
  ];

  return (
    <div className="panel breakdown-panel">
      <div className="breakdown-header">
        <div>
          <p className="eyebrow">Component breakdown</p>
          <h3>{data.symbol} {data.analysisPeriod} candle</h3>
          <p className="breakdown-period">{data.periodStart} → {data.periodEnd}</p>
        </div>
        <span className={`score-chip ${data.regime.bias}`}>{sentiment.toFixed(0)}% {sentimentLabel}</span>
      </div>

      <div className="breakdown-body">
        <svg className="single-candle-svg" viewBox="0 0 190 380" role="img" aria-label="Selected candle with wick and body labels">
          <line x1={wickX} x2={wickX} y1={yFor(candle.high)} y2={yFor(candle.low)} className={`single-candle-wick ${colorClass}`} />
          <rect x={bodyX} y={bodyY} width={bodyWidth} height={bodyHeight} rx="5" className={`single-candle-body ${colorClass}`} />
          <line x1="18" x2="172" y1={yFor(candle.high)} y2={yFor(candle.high)} className="price-guide" />
          <line x1="18" x2="172" y1={yFor(candle.low)} y2={yFor(candle.low)} className="price-guide" />
          <text x="18" y={Math.max(14, yFor(candle.high) - 5)} className="single-candle-label">High {formatNumber(candle.high)}</text>
          <text x="18" y={Math.min(374, yFor(candle.low) + 15)} className="single-candle-label">Low {formatNumber(candle.low)}</text>
          <text x="128" y={yFor(candle.open) - 6} className="single-candle-label">Open {formatNumber(candle.open)}</text>
          <text x="128" y={yFor(candle.close) + 15} className="single-candle-label">Close {formatNumber(candle.close)}</text>
        </svg>

        <div className="component-stack">
          <div className="range-bar" aria-label="Range composition">
            {components.map((component) => (
              <span key={component.name} className={`range-segment ${component.tone}`} style={segmentStyle(component.percent)} title={`${component.name}: ${formatPercent(component.percent ?? null, 1)}`} />
            ))}
          </div>
          {components.map((component) => (
            <div key={component.name} className="component-row">
              <div>
                <strong>{component.name}</strong>
                <span>{component.bias}</span>
              </div>
              <div className={`component-value ${component.tone}`}>
                {formatNumber(component.value)} · {formatPercent(component.percent ?? null, 1)}
              </div>
            </div>
          ))}
          <div className="sentiment-meter">
            <div className="sentiment-track">
              <span className="sentiment-fill bearish" style={{ width: `${100 - sentiment}%` }} />
              <span className="sentiment-fill bullish" style={{ width: `${sentiment}%` }} />
              <span className="sentiment-marker" style={{ left: `${sentiment}%` }} />
            </div>
            <div className="sentiment-labels">
              <span>Bearish</span>
              <span>Neutral</span>
              <span>Bullish</span>
            </div>
          </div>
          <p className="breakdown-note">
            Body and wick percentages are calculated directly from the selected candle range so the component view works for daily, weekly, or monthly candles.
          </p>
        </div>
      </div>
    </div>
  );
}


function ProfilePanel({ profile }) {
  if (!profile) return null;
  return (
    <div className="panel profile-panel">
      <div className="profile-header">
        <div>
          <p className="eyebrow">Trading profile</p>
          <h3>{profile.name}</h3>
          <p className="profile-horizon">{profile.horizon}</p>
        </div>
        <span className="profile-score">Setup {profile.setupScore >= 0 ? '+' : ''}{profile.setupScore}</span>
      </div>
      <div className="profile-summary-grid">
        <Metric label="Posture" value={profile.posture} />
        <Metric label="Setup quality" value={profile.setupQuality} />
      </div>
      <div className="profile-read">
        <strong>Long read</strong>
        <p>{profile.longRead}</p>
      </div>
      <div className="profile-read">
        <strong>Short / defensive read</strong>
        <p>{profile.shortRead}</p>
      </div>
      <div className="profile-triggers">
        <div>
          <strong>Confirmation</strong>
          <span>{profile.confirmationTrigger}</span>
        </div>
        <div>
          <strong>Invalidation cue</strong>
          <span>{profile.invalidationCue}</span>
        </div>
      </div>
      <h4>Checklist</h4>
      <ul>
        {profile.checklist.map((item) => <li key={item}>{item}</li>)}
      </ul>
      <p className="profile-note">{profile.notes.join(' ')}</p>
    </div>
  );
}

function App() {
  const [symbol, setSymbol] = useState('SPY');
  const [period, setPeriod] = useState('week');
  const [profile, setProfile] = useState('swing');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const analyze = async (nextSymbol = symbol, nextPeriod = period, nextProfile = profile) => {
    const cleanSymbol = String(nextSymbol || 'SPY').trim().toUpperCase();
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/analyze?symbol=${encodeURIComponent(cleanSymbol)}&period=${encodeURIComponent(nextPeriod)}&profile=${encodeURIComponent(nextProfile)}`);
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Request failed');
      }
      setSymbol(cleanSymbol);
      setPeriod(nextPeriod);
      setProfile(nextProfile);
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    analyze('SPY', 'week', 'swing');
  }, []);

  const selectedSeries = data?.series ?? [];
  const stats = data?.stats ?? {};

  return (
    <div className="app-shell">
      <main className="app-card">
        <header className="hero">
          <div>
            <p className="eyebrow">Single-candle analyzer</p>
            <h1>Candle Analyzer</h1>
            <p className="subtitle">
              Classifies one completed candle with a swing-trading watchlist profile. Default view: previous completed weekly candle for SPY.
            </p>
          </div>
          <div className="badge">Deterministic OHLC analysis</div>
        </header>

        <form
          className="controls"
          onSubmit={(event) => {
            event.preventDefault();
            analyze(symbol, period, profile);
          }}
        >
          <label>
            Symbol
            <input value={symbol} onChange={(event) => setSymbol(event.target.value)} placeholder="SPY" />
          </label>
          <label>
            Period
            <select value={period} onChange={(event) => setPeriod(event.target.value)}>
              {PERIOD_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Profile
            <select value={profile} onChange={(event) => setProfile(event.target.value)}>
              {PROFILE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={loading}>
            {loading ? 'Analyzing…' : 'Analyze'}
          </button>
        </form>

        {error ? <div className="error-banner">{error}</div> : null}

        {data ? (
          <section className="results-grid">
            <div className="result-hero">
              <div className="result-title-row">
                <h2>
                  {data.symbol} · {data.regime.label}
                </h2>
                <span className={`score-chip ${data.regime.bias}`}>Score {data.regime.score >= 0 ? '+' : ''}{data.regime.score}</span>
              </div>
              <div className="result-meta">
                <span>Confidence {data.regime.confidence}%</span>
                <span>Risk {data.regime.riskLevel}</span>
                <span>
                  Period {data.periodStart} → {data.periodEnd}
                </span>
              </div>
              <p className="summary">{data.summary}</p>
              <div className="warning-box">
                This app classifies a single completed candle. It does not fetch option chains or recommend trades.
              </div>
            </div>

            <ProfilePanel profile={data.profile} />

            <div className="panel">
              <h3>Key reasons</h3>
              <ul>
                {data.reasons.map((reason) => <li key={reason}>{reason}</li>)}
              </ul>
            </div>

            <div className="panel">
              <h3>Caution flags</h3>
              {data.cautionFlags.length ? (
                <ul>
                  {data.cautionFlags.map((flag) => <li key={flag}>{flag}</li>)}
                </ul>
              ) : (
                <p>No major caution flags detected.</p>
              )}
            </div>

            <div className="panel chart-panel">
              <h3>Candle chart</h3>
              <CandleChart candles={selectedSeries} selectedPeriodEnd={data.periodEnd} />
            </div>

            <CandleBreakdown data={data} />

            <div className="panel metrics-panel">
              <h3>Key metrics</h3>
              <div className="metrics-grid">
                <Metric label="Range" value={formatNumber(stats.range)} />
                <Metric label="Body" value={formatNumber(stats.body)} />
                <Metric label="Upper wick" value={formatNumber(stats.upperWick)} />
                <Metric label="Lower wick" value={formatNumber(stats.lowerWick)} />
                <Metric label="Close location" value={formatNumber(stats.closeLocation, 4)} />
                <Metric label="Body % of range" value={formatPercent(stats.bodyPercentOfRange ?? null, 1)} />
                <Metric label="Upper wick %" value={formatPercent(stats.upperWickPercentOfRange ?? null, 1)} />
                <Metric label="Lower wick %" value={formatPercent(stats.lowerWickPercentOfRange ?? null, 1)} />
                <Metric label="Gap %" value={formatPercent(stats.gapPercent ?? null, 2)} />
                <Metric label="Volume vs avg" value={formatPercent(stats.volumeVsAveragePercent ?? null, 1)} />
                <Metric label="Range vs avg" value={formatPercent(stats.rangeVsAveragePercent ?? null, 1)} />
                <Metric label="Dist. from 8 SMA" value={formatPercent(stats.distanceFrom8SmaPercent ?? null, 2)} />
                <Metric label="Dist. from 20 SMA" value={formatPercent(stats.distanceFrom20SmaPercent ?? null, 2)} />
              </div>
            </div>

            <div className="panel table-panel">
              <h3>Raw OHLC</h3>
              <table>
                <tbody>
                  <tr><th>Open</th><td>{formatNumber(data.candle.open)}</td></tr>
                  <tr><th>High</th><td>{formatNumber(data.candle.high)}</td></tr>
                  <tr><th>Low</th><td>{formatNumber(data.candle.low)}</td></tr>
                  <tr><th>Close</th><td>{formatNumber(data.candle.close)}</td></tr>
                  <tr><th>Volume</th><td>{Math.round(data.candle.volume).toLocaleString()}</td></tr>
                </tbody>
              </table>
            </div>

            <div className="panel table-panel">
              <h3>Trend context</h3>
              <table>
                <tbody>
                  <tr><th>8 SMA</th><td>{formatNumber(stats.sma8)}</td></tr>
                  <tr><th>20 SMA</th><td>{formatNumber(stats.sma20)}</td></tr>
                  <tr><th>50 SMA</th><td>{formatNumber(stats.sma50)}</td></tr>
                  <tr><th>200 SMA</th><td>{formatNumber(stats.sma200)}</td></tr>
                  <tr><th>8 SMA above 20 SMA</th><td>{stats.sma8Above20 == null ? 'N/A' : stats.sma8Above20 ? 'Yes' : 'No'}</td></tr>
                  <tr><th>20 SMA slope</th><td>{formatNumber(stats.sma20Slope, 4)}</td></tr>
                  <tr><th>50 SMA slope</th><td>{formatNumber(stats.sma50Slope, 4)}</td></tr>
                  <tr><th>Higher high / higher low</th><td>{stats.higherHigh && stats.higherLow ? 'Yes' : 'No'}</td></tr>
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <div className="placeholder">Run an analysis to see the candle classification.</div>
        )}
      </main>
    </div>
  );
}

export default App;
