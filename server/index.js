import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createApp } from './app.js';

const app = createApp();
const __filename = fileURLToPath(import.meta.url);
const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === __filename;
const port = Number(process.env.PORT ?? 3001);

if (isMainModule) {
  app.listen(port, () => {
    console.log(`Candle Analyzer server listening on http://localhost:${port}`);
  });
}

export { app, createApp };
