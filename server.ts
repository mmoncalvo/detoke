// Entry point: Express serves the API on /api and the web app on the same port.
// In development it mounts Vite as middleware; in production it serves dist/.
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
import express from 'express';
import { config } from './server/config.js';
import { initDb } from './server/db.js';
import { createApp } from './server/app.js';
import { htmlWithMeta } from './server/services/pageMeta.js';
import { initRealtime } from './server/services/realtime.js';
import { inlineScriptHashes } from './server/middleware/security.js';
import { checkMail } from './server/services/mail.js';

const root = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  await initDb();
  void checkMail();
  const dist = path.join(root, 'dist');
  const html = config.isProduction ? await fs.readFile(path.join(dist, 'index.html'), 'utf8') : '';
  const app = createApp({ scriptHashes: inlineScriptHashes(html) });

  if (config.isProduction) {
    // Order and business pages carry their link preview (WhatsApp does not run JavaScript).
    app.use(htmlWithMeta(async () => html));
    app.use(express.static(dist, { index: false }));
    app.get(/^(?!\/(api|data)(\/|$)).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true, hmr: { port: config.port + 20000 } }, appType: 'spa' });
    app.use(htmlWithMeta(async (req) => vite.transformIndexHtml(req.originalUrl, await fs.readFile(path.join(root, 'index.html'), 'utf8'))));
    app.use(vite.middlewares);
  }

  // Socket.IO shares the HTTP server, so it works on the same port in dev and on Render.
  const server = createServer(app);
  initRealtime(server);
  server.listen(config.port, '0.0.0.0', () => {
    console.log(`detoke listening on http://localhost:${config.port}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
