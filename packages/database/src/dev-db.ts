import path from 'node:path';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const port = Number(process.env.DEV_DB_PORT ?? 5432);
const dataDir = path.resolve(process.cwd(), '../../.pglite-data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

async function main() {
  const db = await PGlite.create({ dataDir });
  const server = new PGLiteSocketServer({
    db,
    port,
    host: '127.0.0.1',
  });

  await server.start();
  console.log(`Twiggy Genie local PostgreSQL (PGlite) listening on 127.0.0.1:${port}`);
  console.log(`Data directory: ${dataDir}`);
  console.log(`DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:${port}/postgres?schema=public`);

  const shutdown = async () => {
    console.log('\nStopping local PostgreSQL server...');
    await server.stop();
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start PGlite PostgreSQL server:', err);
  process.exit(1);
});
