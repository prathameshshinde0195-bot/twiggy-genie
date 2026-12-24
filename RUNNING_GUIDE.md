# Twiggy Genie — Running Guide

This guide gets the entire Twiggy Genie monorepo (Database + Express Commerce API + Official Remote MCP Server + Next.js 15 Web App) running locally in under 5 minutes.

## 1. Required Software

- **Node.js** `>= 20` (verified on `v24.24.0`)
- **pnpm** `10.12.1` (`npm install -g pnpm@10.12.1`)
- **Git** `>= 2.40`
- **PostgreSQL**: Optional! No Docker or local Postgres service is required for development — the repo ships a zero-Docker **PGlite** wire-protocol PostgreSQL server (`pnpm dev:db`). For production or Docker Postgres, simply set `DATABASE_URL`.

> **Windows PowerShell tip:** If PowerShell blocks `.ps1` shims, replace `pnpm` with `pnpm.cmd` and `npm` with `npm.cmd`.

## 2. Install Dependencies

```bash
pnpm install
```

Packages included:
- **Frontend (`apps/web`)**: Next.js 15, React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Framer Motion, React Hook Form, Zod
- **Backend & MCP (`apps/api`, `packages/mcp-server`)**: Express 5, TypeScript, Prisma 6, PostgreSQL, JWT, bcryptjs, Helmet, CORS, Rate Limit, `@modelcontextprotocol/sdk`
- **AI Agent (`packages/agent`)**: `@google/genai` (Gemini API native function calling) + deterministic guardrail fallback
- **Testing (`tests/`)**: Vitest, Supertest, Playwright (`@playwright/test`)

## 3. Environment Setup

```bash
cp .env.example .env
```

Required variables in `.env`:
```env
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/postgres?schema=public&pgbouncer=true&connection_limit=1"
JWT_SECRET="replace-with-a-strong-64-char-random-secret"
PORT=4000
CORS_ORIGINS="http://localhost:3000,http://127.0.0.1:3000"
NEXT_PUBLIC_API_URL="http://localhost:4000"
GEMINI_API_KEY=""          # Optional locally; enables live Gemini tool calling
GEMINI_MODEL="gemini-2.5-flash"
ORDER_STEP_INTERVAL_MS=20000
```

## 4. Start Database, Migrate & Import Official Dataset

**Terminal 1 — Local PostgreSQL (PGlite):**
```bash
pnpm dev:db
```

**Terminal 2 — Generate Client, Migrate & Seed:**
```bash
pnpm db:generate
pnpm db:push     # or: pnpm db:migrate (uses prisma/migrations/20261225000000_init/migration.sql)
pnpm db:seed     # imports all 120 restaurants, 3,000 dishes, 8 flagged injections + demo user
```

Seeded demo login:
- **Email:** `demo@twiggygenie.ai`
- **Password:** `GenieDemo@2026`

## 5. Build & Start the Full Application

```bash
# Full workspace build
pnpm build

# Start API + MCP server (Terminal 2)
pnpm dev:api

# Start Next.js frontend (Terminal 3)
pnpm dev:web
```

Or run API + Web in parallel: `pnpm dev`

## 6. Local URLs

| Service | URL |
|---|---|
| Frontend (Next.js) | `http://localhost:3000` |
| Backend Commerce API | `http://localhost:4000` |
| Health Check | `http://localhost:4000/health` |
| Remote MCP Endpoint | `http://localhost:4000/mcp` (`Authorization: Bearer <TOKEN>`) |
| Automated Eval Token | `POST http://localhost:4000/api/eval/token` |

## 7. Test, Smoke MCP, E2E & Evaluation Commands

```bash
pnpm typecheck    # TypeScript check across all 8 workspace packages
pnpm test         # Vitest unit + Supertest integration/security tests (19 tests)
pnpm smoke:mcp    # Official MCP SDK Streamable HTTP smoke test (14 assertions)
pnpm test:e2e     # Playwright E2E across 1440px, 768px, and 390px viewports
pnpm eval         # Run 25 official competition intents
pnpm eval:all     # Run all 40 official competition intents
pnpm eval:report  # Regenerate docs/EVAL_REPORT.md from docs/eval-results.json
```

> First-time Playwright browser install (if Chromium is not cached): `pnpm exec playwright install chromium`

## 8. Common Errors & Fixes

- **PowerShell `running scripts is disabled`**: Use `pnpm.cmd` instead of `pnpm`.
- **Prisma `prepared statement "s0" already exists`**: Ensure `?pgbouncer=true&connection_limit=1` is appended to `DATABASE_URL` when using PGlite or pooled Neon connections.
- **Port `5432` / `4000` / `3000` already in use**: Stop existing processes or override `DEV_DB_PORT`, `PORT`, or `-p`.
- **Single-socket PGlite contention**: Run `pnpm test` or `pnpm eval:all` while `pnpm dev:api` is stopped (PGlite serves one socket connection at a time; real PostgreSQL/Neon supports full concurrency).
- **MCP returns `401`**: Call `POST /api/eval/token` first and pass `Authorization: Bearer <TOKEN>`.
