#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import * as z from 'zod/v4';
import { buildApiResponse, sanitizeSymbol } from '../shared/analysis.js';
import { fetchChart } from '../shared/market-data.js';

const PERIODS = ['day', 'week', 'month'];
const GUARDRAILS = [
  'Deterministic OHLC-derived candle and regime analysis only.',
  'Not investment advice.',
  'No trade recommendations.',
  'No order placement.',
  'No options-chain analysis.',
];

function normalizePeriod(period) {
  return PERIODS.includes(period) ? period : 'week';
}

function normalizeSymbols(symbols, fallback = ['SPY']) {
  const values = Array.isArray(symbols) && symbols.length ? symbols : fallback;
  return [...new Set(values.map((symbol) => sanitizeSymbol(symbol)).filter(Boolean))].slice(0, 25);
}

async function analyzeOne(symbol, period) {
  const cleanSymbol = sanitizeSymbol(symbol);
  const cleanPeriod = normalizePeriod(period);
  const dailyCandles = await fetchChart(cleanSymbol, cleanPeriod);
  return buildApiResponse({ symbol: cleanSymbol, period: cleanPeriod, dailyCandles });
}

async function analyzeMany(symbols, period) {
  const results = [];
  for (const symbol of symbols) {
    try {
      const analysis = await analyzeOne(symbol, period);
      results.push({ ok: true, symbol: analysis.symbol, analysis });
    } catch (error) {
      results.push({
        ok: false,
        symbol: sanitizeSymbol(symbol),
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
  return results;
}

function compactReport(results) {
  return results.map((entry) => {
    if (!entry.ok) {
      return `${entry.symbol}: error - ${entry.error}`;
    }
    const { analysis } = entry;
    const flags = analysis.cautionFlags.length ? `; flags: ${analysis.cautionFlags.join(', ')}` : '';
    return `${analysis.symbol}: ${analysis.summary}; period ${analysis.periodStart} to ${analysis.periodEnd}; close ${analysis.candle.close}; bias ${analysis.regime.bias}; risk ${analysis.regime.riskLevel}${flags}`;
  }).join('\n');
}

const server = new McpServer({
  name: 'candle-analyzer',
  version: '0.1.0',
});

server.registerTool('analyze_candle', {
  title: 'Analyze Candle',
  description: 'Analyze the latest completed day/week/month candle for one symbol using deterministic OHLC-derived rules only. Not investment advice.',
  inputSchema: {
    symbol: z.string().default('SPY').describe('Ticker symbol, e.g. SPY, AAPL, MSFT.'),
    period: z.enum(PERIODS).default('week').describe('Completed candle period to analyze.'),
  },
  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },
}, async ({ symbol = 'SPY', period = 'week' }) => {
  const analysis = await analyzeOne(symbol, period);
  const structuredContent = {
    guardrails: GUARDRAILS,
    analysis,
  };
  return {
    content: [{ type: 'text', text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
});

server.registerTool('analyze_symbols', {
  title: 'Analyze Multiple Symbols',
  description: 'Analyze the latest completed day/week/month candle for multiple symbols. Returns deterministic classifications, not recommendations.',
  inputSchema: {
    symbols: z.array(z.string()).min(1).max(25).default(['SPY']).describe('Ticker symbols to analyze. Maximum 25.'),
    period: z.enum(PERIODS).default('week').describe('Completed candle period to analyze.'),
  },
  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },
}, async ({ symbols = ['SPY'], period = 'week' }) => {
  const cleanSymbols = normalizeSymbols(symbols);
  const results = await analyzeMany(cleanSymbols, period);
  const structuredContent = {
    guardrails: GUARDRAILS,
    period: normalizePeriod(period),
    results,
    report: compactReport(results),
  };
  return {
    content: [{ type: 'text', text: structuredContent.report }],
    structuredContent,
  };
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Candle Analyzer MCP server running on stdio');
}

main().catch((error) => {
  console.error('Candle Analyzer MCP server error:', error);
  process.exit(1);
});
