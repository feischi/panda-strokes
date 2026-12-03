import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase } from './db.js';
import { createApp } from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DATABASE_PATH = process.env.DATABASE_PATH || path.resolve(__dirname, '../data/panda-strokes.db');
const DIST_DIR = path.resolve(__dirname, '../dist');
const SERVE_STATIC = process.env.SERVE_STATIC !== 'false';

const db = createDatabase(DATABASE_PATH);
const app = createApp({ db, distDir: DIST_DIR, serveStatic: SERVE_STATIC });

const server = app.listen(PORT, HOST, () => {
  console.log(`Panda Strokes server listening on http://${HOST}:${PORT} (db: ${DATABASE_PATH})`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
