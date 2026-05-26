#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApiResponse } from '../../shared/analysis.js';
import { fetchChart } from '../../shared/market-data.js';
import {
  classifyManagerPosture,
  classifyRiskBudget,
  formatMarkdownReport,
  makeProfileSnapshot,
  summarizeOptionAvailability,
} from '../../shared/market-review.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');
const configPath = path.join(root, '.hermes/config/fi-market-review-symbols.json');
const outputDir = path.join(root, '.hermes/market-reviews');
const schwabRepo = '/home/ubuntu/tools/schwab-marketdata-mcp';

function parseArgs(argv) {
  const args = { mode: 'all', out: null, json: false };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--mode') args.mode = argv[++i] ?? args.mode;
    else if (arg === '--out') args.out = argv[++i] ?? args.out;
    else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
  }
  return args;
}

function printHelp() {
  console.log(`FI Market OS Review\n\nUsage:\n  .hermes/scripts/fi-market-os.mjs [--mode all|investing|swing|day|wheel] [--out path] [--json]\n\nOutputs a local Markdown report for investing, swing trading, day trading, and income/wheel readiness.\nRead-only data only; no order placement or direct trade instructions.`);
}

function runSchwab(payload) {
  const script = String.raw`
import asyncio, json, os
from pathlib import Path
for line in Path('.env').read_text().splitlines():
    if not line or line.strip().startswith('#') or '=' not in line:
        continue
    k, v = line.split('=', 1)
    os.environ.setdefault(k, v.strip().strip('"').strip("'"))
from schwab_marketdata_mcp.models import GetQuotesInput, GetOptionExpirationChainInput
from schwab_marketdata_mcp.tools.meta import health_check_impl
from schwab_marketdata_mcp.tools.quotes import get_quotes_impl
from schwab_marketdata_mcp.tools.options import get_option_expiration_chain_impl

payload = json.loads(os.environ['FI_MARKET_REVIEW_PAYLOAD'])

async def main():
    result = {'health': await health_check_impl()}
    if payload.get('quotes'):
        result['quotes'] = await get_quotes_impl(GetQuotesInput(symbols=payload['quotes'], fields=['QUOTE']))
    options = {}
    for symbol in payload.get('options', []):
        try:
            options[symbol] = await get_option_expiration_chain_impl(GetOptionExpirationChainInput(symbol=symbol))
        except Exception as exc:
            options[symbol] = {'error': type(exc).__name__}
    result['options'] = options
    print(json.dumps(result))

asyncio.run(main())
`;
  const env = {
    ...process.env,
    FI_MARKET_REVIEW_PAYLOAD: JSON.stringify(payload),
    SCHWAB_CACHE_ENABLED: process.env.SCHWAB_CACHE_ENABLED ?? 'false',
  };
  const res = spawnSync('uv', ['run', 'python', '-c', script], {
    cwd: schwabRepo,
    env,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(`Schwab local call failed: ${res.stderr || res.stdout}`);
  }
  const lines = res.stdout.trim().split('\n').filter(Boolean);
  return JSON.parse(lines.at(-1));
}

function normalizeQuoteMap(raw) {
  const map = {};
  for (const [symbol, value] of Object.entries(raw ?? {})) {
    const quote = value?.quote ?? value?.regular ?? value;
    map[symbol] = {
      lastPrice: quote?.lastPrice ?? quote?.mark ?? quote?.closePrice ?? null,
      netPercentChange: quote?.netPercentChange ?? quote?.markPercentChange ?? null,
      totalVolume: quote?.totalVolume ?? null,
      bid: quote?.bidPrice ?? null,
      ask: quote?.askPrice ?? null,
      securityStatus: quote?.securityStatus ?? value?.securityStatus ?? null,
    };
  }
  return map;
}

async function analyzeSymbol(symbol, period, profile) {
  const candles = await fetchChart(symbol, period);
  return buildApiResponse({ symbol, period, dailyCandles: candles, profile });
}

async function analyzeSet(symbols, period, profile) {
  const entries = [];
  for (const symbol of symbols) {
    try {
      entries.push(await analyzeSymbol(symbol, period, profile));
    } catch (error) {
      entries.push({ symbol, error: error.message, regime: { label: 'data_error', score: 0, riskLevel: 'elevated' }, cautionFlags: ['Candle data unavailable'] });
    }
  }
  return entries;
}

function modeSymbols(config, mode) {
  if (mode === 'investing') return [...new Set([...(config.broadMarket ?? [])])];
  if (mode === 'swing' || mode === 'wheel') return [...new Set([...(config.watchlist ?? [])])];
  if (mode === 'day') return ['SPY', 'QQQ'];
  return [...new Set([...(config.broadMarket ?? []), ...(config.watchlist ?? [])])];
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    printHelp();
    return;
  }
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  const broadSymbols = config.broadMarket ?? [];
  const watchSymbols = config.watchlist ?? [];
  const allQuoteSymbols = modeSymbols(config, args.mode);
  const optionSymbols = args.mode === 'investing' || args.mode === 'day' ? [] : (config.optionContext ?? []);

  let schwab;
  try {
    schwab = runSchwab({ quotes: allQuoteSymbols, options: optionSymbols });
  } catch (error) {
    const asOf = new Date().toISOString();
    mkdirSync(outputDir, { recursive: true });
    const stamp = asOf.replace(/[:.]/g, '').replace('T', '_').slice(0, 16) + 'Z';
    const out = args.out ? path.resolve(args.out) : path.join(outputDir, `${stamp}-fi-market-os-${args.mode}-blocked.md`);
    const report = [
      `# FI Market OS Review — blocked`,
      '',
      '## Data health',
      '',
      `- As of: ${asOf}`,
      '- Schwab local call: failed before usable quote/options context was available.',
      `- Error class: ${error instanceof Error ? error.name : 'Error'}`,
      '',
      '## Blocked status',
      '',
      'Report generation stopped before using quote, option, or candle conclusions so the review does not mix healthy-looking analysis with degraded market-data context.',
      '',
      '## Guardrails',
      '',
      '- Read-only market/reference workflow only.',
      '- No order placement, account access, buy/sell instructions, or direct investment advice.',
      '- No secrets or raw credential values included.',
      '',
      '## Next checks',
      '',
      '- Verify Schwab OAuth/client configuration in the Schwab MCP environment.',
      '- Re-run after Schwab health and quote calls are both usable.',
      '',
    ].join('\n');
    writeFileSync(out, report, 'utf8');
    if (args.json) console.log(JSON.stringify({ out, blocked: true, reason: 'schwab_unavailable' }, null, 2));
    else console.log(`FI Market OS Review blocked: ${out}`);
    return;
  }
  const quotes = normalizeQuoteMap(schwab.quotes);

  const broadWeekly = await analyzeSet(broadSymbols, config.periods?.primary ?? 'week', 'manager');
  const broadMonthly = await analyzeSet(broadSymbols, config.periods?.longHorizon ?? 'month', 'investing');
  const watchWeekly = await analyzeSet(watchSymbols, config.periods?.primary ?? 'week', 'swing');
  const watchDaily = await analyzeSet(watchSymbols, 'day', 'day');
  const watchMonthly = await analyzeSet(watchSymbols, config.periods?.longHorizon ?? 'month', 'investing');

  const broad = broadWeekly.map((item) => ({ ...item, quote: quotes[item.symbol] ?? {} }));
  const watchlist = watchWeekly.map((item) => ({ ...item, quote: quotes[item.symbol] ?? {} }));
  const options = Object.fromEntries(Object.entries(schwab.options ?? {}).map(([symbol, chain]) => [symbol, summarizeOptionAvailability(symbol, chain)]));
  const posture = classifyManagerPosture(broadWeekly);

  const dailyBySymbol = Object.fromEntries(watchDaily.map((item) => [item.symbol, item]));
  const monthlyBySymbol = Object.fromEntries([...broadMonthly, ...watchMonthly].map((item) => [item.symbol, item]));
  const weeklyBySymbol = Object.fromEntries([...broadWeekly, ...watchWeekly].map((item) => [item.symbol, item]));
  const snapshotSymbols = modeSymbols(config, args.mode).slice(0, 12);
  const profileSnapshots = snapshotSymbols.map((symbol) => makeProfileSnapshot(symbol, dailyBySymbol[symbol], weeklyBySymbol[symbol], monthlyBySymbol[symbol]));

  const asOf = new Date().toISOString();
  const report = formatMarkdownReport({ asOf, schwabHealth: schwab.health, broad, watchlist, options, profileSnapshots, posture });
  mkdirSync(outputDir, { recursive: true });
  const stamp = asOf.replace(/[:.]/g, '').replace('T', '_').slice(0, 16) + 'Z';
  const out = args.out ? path.resolve(args.out) : path.join(outputDir, `${stamp}-fi-market-os-${args.mode}.md`);
  writeFileSync(out, report, 'utf8');

  if (args.json) {
    console.log(JSON.stringify({ out, posture, riskBudget: classifyRiskBudget(posture.posture) }, null, 2));
  } else {
    console.log(`FI Market OS Review written: ${out}`);
  }
}

main().catch((error) => {
  console.error(`FI Market OS Review failed: ${error.message}`);
  process.exit(1);
});
