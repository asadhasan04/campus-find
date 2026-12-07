import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../.pgdata');
const host = '127.0.0.1';
const port = Number(process.env.PG_PORT || 5432);

async function start() {
  const db = new PGlite(dataDir);
  await db.waitReady;

  const server = new PGLiteSocketServer({
    db,
    host,
    port,
  });

  await server.start();
  console.info(`[LOCAL-PG] Persistent PostgreSQL wire server listening on ${host}:${port} (dataDir=${dataDir})`);

  const shutdown = async () => {
    await server.stop();
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

start().catch((err) => {
  console.error('[LOCAL-PG] Failed to start:', err);
  process.exit(1);
});
