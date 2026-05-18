const guardrails = [
  'Deterministic OHLC-derived candle and regime analysis only',
  'Not investment advice',
  'No trade recommendations',
  'No order placement',
  'No options-chain analysis',
];

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'Candle Analyzer API',
    version: '1.0.0',
    description:
      'Deterministic candle/regime analysis for completed OHLC data. Not investment advice. No trade recommendations, no order placement, and no options-chain analysis.'
  },
  servers: [{ url: '/' }],
  paths: {
    '/api/health': {
      get: {
        operationId: 'getHealth',
        summary: 'Health check',
        description: 'Returns service liveness.',
        responses: {
          200: {
            description: 'Service is healthy.',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    ok: { type: 'boolean', const: true },
                  },
                  required: ['ok'],
                },
              },
            },
          },
        },
      },
    },
    '/api/analyze': {
      get: {
        operationId: 'analyzeCandles',
        summary: 'Analyze a completed candle series',
        description:
          'Returns deterministic OHLC-derived analysis for a symbol and period. Not investment advice. No trade recommendations, order placement, or options-chain analysis.',
        parameters: [
          {
            name: 'symbol',
            in: 'query',
            required: false,
            description: 'Ticker symbol to analyze.',
            schema: {
              type: 'string',
              default: 'SPY',
            },
          },
          {
            name: 'period',
            in: 'query',
            required: false,
            description: 'Analysis period.',
            schema: {
              type: 'string',
              enum: ['day', 'week', 'month'],
              default: 'week',
            },
          },
        ],
        responses: {
          200: {
            description: 'Deterministic analysis result.',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    symbol: { type: 'string' },
                    analysisPeriod: { type: 'string', enum: ['day', 'week', 'month'] },
                    targetHorizon: { type: 'string' },
                    periodStart: { type: 'string' },
                    periodEnd: { type: 'string' },
                    candle: {
                      type: 'object',
                      additionalProperties: false,
                      properties: {
                        open: { type: 'number' },
                        high: { type: 'number' },
                        low: { type: 'number' },
                        close: { type: 'number' },
                        volume: { type: 'number' },
                      },
                      required: ['open', 'high', 'low', 'close', 'volume'],
                    },
                    regime: {
                      type: 'object',
                      additionalProperties: true,
                      properties: {
                        score: { type: 'number' },
                        label: {
                          type: 'string',
                          enum: ['bullish', 'neutral-bullish', 'neutral', 'neutral-bearish', 'bearish', 'cautionary'],
                        },
                        bias: { type: 'string' },
                        confidence: { type: 'number' },
                        riskLevel: { type: 'string' },
                      },
                      required: ['score', 'label', 'bias', 'confidence', 'riskLevel'],
                    },
                    reasons: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                    cautionFlags: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                    stats: {
                      type: 'object',
                      additionalProperties: true,
                    },
                    summary: { type: 'string' },
                    series: {
                      type: 'array',
                      items: {
                        type: 'object',
                        additionalProperties: true,
                      },
                    },
                  },
                  required: [
                    'symbol',
                    'analysisPeriod',
                    'targetHorizon',
                    'periodStart',
                    'periodEnd',
                    'candle',
                    'regime',
                    'reasons',
                    'cautionFlags',
                    'stats',
                    'summary',
                    'series',
                  ],
                },
              },
            },
          },
        },
      },
    },
  },
};

export const agentProfile = {
  name: 'Candle Analyzer',
  description: 'Deterministic OHLC-derived candle and regime analysis for completed candles.',
  version: '1.0.0',
  homepage: '/',
  documentationUrl: '/openapi.json',
  dashboardUrl: 'https://test.streetcats.tech/',
  auth: {
    mode: 'basic',
    note: 'Agent profile endpoints may be gated in the test lab.',
  },
  guardrails,
  tools: [
    {
      name: 'api.health',
      method: 'GET',
      path: '/api/health',
      description: 'Health check endpoint.',
    },
    {
      name: 'api.analyze',
      method: 'GET',
      path: '/api/analyze',
      description: 'Deterministic candle analysis endpoint.',
      queryParameters: {
        symbol: 'Ticker symbol to analyze.',
        period: 'day | week | month',
      },
    },
  ],
  endpoints: {
    agentProfile: '/agents.json',
    wellKnownAgentProfile: '/.well-known/agent.json',
    openApi: '/openapi.json',
  },
  notes: [
    'No investment advice.',
    'No trade recommendations.',
    'No order placement.',
    'No options-chain analysis.',
  ],
};
