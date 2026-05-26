import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { agentProfile, openApiDocument } from './agent-profile.js';
import { buildApiResponse, sanitizeSymbol } from '../shared/analysis.js';
import { fetchChart } from '../shared/market-data.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');


export function createApp() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/analyze', async (req, res) => {
    try {
      const symbol = sanitizeSymbol(req.query.symbol ?? 'SPY');
      const period = ['day', 'week', 'month'].includes(req.query.period) ? req.query.period : 'week';
      const profile = ['investing', 'swing', 'day', 'manager'].includes(req.query.profile) ? req.query.profile : 'swing';
      const dailyCandles = await fetchChart(symbol, period);
      const result = buildApiResponse({ symbol, period, dailyCandles, profile });
      res.json(result);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  app.get('/agents.json', (_req, res) => {
    res.type('json').json(agentProfile);
  });

  app.get('/.well-known/agent.json', (_req, res) => {
    res.type('json').json(agentProfile);
  });

  app.get('/openapi.json', (_req, res) => {
    res.type('json').json(openApiDocument);
  });

  if (process.env.NODE_ENV === 'production' && existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}
