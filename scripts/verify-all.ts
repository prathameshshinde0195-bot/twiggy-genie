import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const dbUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/postgres?schema=public&pgbouncer=true&connection_limit=1';
const env = { ...process.env, DATABASE_URL: dbUrl, NODE_ENV: 'test', ORDER_STEP_INTERVAL_MS: '0' };

async function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

async function waitForHealth(url: string, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {}
    await sleep(300);
  }
  return false;
}

async function main() {
  const dbProc = spawn('pnpm.cmd', ['--filter', '@twiggy/database', 'exec', 'tsx', 'src/dev-db.ts'], {
    stdio: 'pipe',
    shell: true,
    env,
  });
  let dbReady = false;
  dbProc.stdout.on('data', (d) => {
    const s = d.toString();
    process.stdout.write('[DB] ' + s);
    if (s.includes('listening on')) dbReady = true;
  });
  dbProc.stderr.on('data', (d) => process.stderr.write('[DB ERR] ' + d.toString()));

  const cleanup = () => {
    try { dbProc.kill('SIGTERM'); } catch {}
  };
  process.on('exit', cleanup);

  for (let i = 0; i < 60 && !dbReady; i++) await sleep(250);
  if (!dbReady) throw new Error('PGlite DB did not start in time');

  console.log('\n--- 1. Pushing Prisma schema ---');
  execSync('pnpm.cmd --filter @twiggy/database exec prisma db push --skip-generate --accept-data-loss', { stdio: 'inherit', env });

  console.log('\n--- 2. Seeding official dataset (120 restaurants, 3,000 dishes) ---');
  execSync('pnpm.cmd --filter @twiggy/database seed', { stdio: 'inherit', env });

  console.log('\n--- 3. Running Vitest Unit + Integration + Security Tests ---');
  execSync('pnpm.cmd test', { stdio: 'inherit', env });

  console.log('\n--- 4. Running Full 40-Intent Evaluation Framework ---');
  execSync('pnpm.cmd --filter @twiggy/evaluation eval:all', { stdio: 'inherit', env });

  console.log('\n--- 5. Starting API & Running Official MCP SDK Smoke Test ---');
  const apiProc = spawn('node', ['apps/api/dist/index.js'], { stdio: 'pipe', env: { ...env, PORT: '4000' } });
  apiProc.stdout.on('data', (d) => process.stdout.write('[API] ' + d.toString()));
  apiProc.stderr.on('data', (d) => process.stderr.write('[API ERR] ' + d.toString()));
  try {
    const ok = await waitForHealth('http://127.0.0.1:4000/health', 15000);
    if (!ok) throw new Error('API /health did not respond');
    execSync('pnpm.cmd --filter @twiggy/mcp-server exec tsx ../../scripts/smoke-mcp.ts', { stdio: 'inherit', env: { ...env, API_BASE_URL: 'http://127.0.0.1:4000' } });
  } finally {
    try { apiProc.kill('SIGTERM'); } catch {}
  }

  cleanup();
  console.log('\n=== FULL END-TO-END VERIFICATION COMPLETE ===');
  process.exit(0);
}

main().catch((err) => {
  console.error('\nVERIFICATION FAILED:', err);
  process.exit(1);
});
