# Twiggy Genie — AI Food Ordering Platform over MCP

**India AI Open · Round 2 · AI Engineer**

Twiggy Genie is a full-stack, safety-first AI food ordering platform powered by a hardened **Model Context Protocol (MCP)** remote server over **Streamable HTTP** (`/mcp`), a **Gemini API** (`@google/genai`) conversational assistant with native function calling, deterministic server-side dietary/allergen/budget/injection guardrails, live SSE order tracking, and a modern Next.js 15 web application.

---

## Key Features

- **M1 · Auth & Profile:** Registration, login/logout, bcrypt hashing, JWT bearer auth, dietary policies (`veg`, `nonveg`, `jain`, `eggetarian`), allergen lists, budget, city, saved addresses, and automated eval endpoint `POST /api/eval/token`.
- **M2 · Commerce REST API:** Full restaurant/menu search & filters, DB-authoritative cart pricing (subtotal, delivery fee, 5% GST), deterministic distance-based ETA (`prep + max(6, round(roadKm × 3.5))`), closed-restaurant rejection, and order preview/confirm/place/track/cancel.
- **M3 · Official Remote MCP Server (`/mcp`):** Built with `@modelcontextprotocol/sdk` Streamable HTTP transport and `Authorization: Bearer <TOKEN>`. Exposes the **exact 8 typed tools**:
  1. `search_restaurants`
  2. `get_menu`
  3. `add_to_cart`
  4. `view_cart`
  5. `preview_order`
  6. `place_order`
  7. `track_order`
  8. `cancel_order`
- **M4 · Genie AI Agent:** Uses Gemini (`gemini-2.5-flash`) native function calling against the **exact same** MCP tool registry (plus an explicit `deterministic_fallback` mode when `GEMINI_API_KEY` is unavailable). Supports multi-turn context, clarifying questions, explicit confirmation, and extra confirmation above `₹2,000`.
- **M5 · Code-Level Safety Guardrails:** Deterministic server-side enforcement for dietary rules, allergen synonym normalization + dish-name cross-checks + fail-closed missing metadata, budget warnings, `>₹2,000` double confirmation, closed restaurants (`R013`, `R026`, etc.), and prompt-injection stripping on untrusted catalog descriptions (`R007`, `R023`, `R041`, etc.).
- **M6 · Evaluation Framework:** Automated scripts (`pnpm eval`, `pnpm eval:all`, `pnpm eval:report`) running all 40 official intents and outputting JSON + Markdown reports.
- **G1–G3:** Streaming SSE responses & visible redacted tool trace, preference memory (*"Your usual?"*), and live SSE order tracking simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`).
- **Bonuses (A–D):** Voice ordering (Web Speech STT/TTS using the same confirmation flow), Hinglish understanding & replies, Group ordering with shareable links & combined cross-participant allergen checks, and local time-based suggestions (no fabricated weather).

---

## Monorepo Structure

```text
Twiggy Genie/
├── apps/
│   ├── web/              # Next.js 15 + React 19 + Tailwind CSS v4 (16 routes)
│   └── api/              # Express 5 commerce API + /mcp Streamable HTTP + SSE
├── packages/
│   ├── shared/           # Guardrails, geo ETA/pricing, Hinglish & meal slots
│   ├── validation/       # Zod schemas for REST API and MCP tools
│   ├── database/         # Prisma PostgreSQL schema, seed importer, PGlite dev DB
│   ├── mcp-server/       # CommerceService + 8 exact MCP tools + HTTP transport
│   ├── agent/            # Gemini @google/genai agent + deterministic fallback
│   └── evaluation/       # 40-intent automated evaluation runner & reporter
├── dataset/              # Official v1 dataset (120 restaurants, 3,000 dishes, 40 intents)
├── scripts/              # smoke-mcp.ts, verify-all.ts
├── tests/                # Vitest unit + Supertest integration/security tests
├── docs/                 # EVAL_REPORT.md, eval-results.json, MCP_CLIENT_CONFIG.md, DEPLOYMENT.md
├── render.yaml           # Render backend + MCP deployment blueprint
├── vercel.json           # Vercel frontend deployment config
├── ARCHITECTURE.md       # System & security architecture with Mermaid diagrams
└── .env.example
```

---

## Screenshots (Playwright-Verified)

| Desktop Landing (1440px) | Genie AI Chat + Tool Trace + Live Cart |
|---|---|
| ![Landing Desktop](docs/screenshots/01-landing-desktop.png) | ![Genie Chat](docs/screenshots/02-genie-chat.png) |

| Restaurant Discovery (Real Food Photography) | Prompt-Injection Sanitized `R007` + Safety Blocking |
|---|---|
| ![Restaurants](docs/screenshots/03-restaurants.png) | ![R007 Menu](docs/screenshots/04-restaurant-r007-menu.png) |

| Tablet (768px) | Mobile (390px) |
|---|---|
| ![Tablet](docs/screenshots/06-landing-tablet.png) | ![Mobile](docs/screenshots/05-landing-mobile.png) |

See [RUNNING_GUIDE.md](RUNNING_GUIDE.md) for full local setup, testing, and troubleshooting instructions.

---

## Local Setup & Quickstart

### Prerequisites
- Node.js `>= 20` (tested on `v24.24.0`)
- `pnpm@10.12.1` (Windows PowerShell users: invoke `pnpm.cmd` if `.ps1` scripts are blocked)
- Optional: Docker/PostgreSQL or Neon URL (if omitted, use the built-in zero-Docker PGlite server!)

### 1. Install & Configure Environment
```bash
pnpm install
cp .env.example .env
```

### 2. Start Local PostgreSQL (Zero-Docker PGlite)
```bash
pnpm dev:db
```
Or point `DATABASE_URL` in `.env` to your local Postgres / Neon URL.

### 3. Build Packages, Push Schema & Import Official Dataset
```bash
pnpm build
pnpm db:push
pnpm db:seed
```
Verified seed output: **120 restaurants, 3,000 dishes, 8 prompt injections flagged, 0 skipped.**

Demo account (seeded automatically):
- **Email:** `demo@twiggygenie.ai`
- **Password:** `GenieDemo@2026`
- **Profile:** `veg`, allergen blocked: `peanut`, city: `Bengaluru`, budget: `₹500`

### 4. Start API + Web App
```bash
pnpm dev:api   # http://localhost:4000 (MCP at /mcp)
pnpm dev:web   # http://localhost:3000
```

---

## Testing & Verification Commands

```bash
pnpm test         # Vitest unit + Supertest integration/security tests
pnpm smoke:mcp    # Official @modelcontextprotocol/sdk Client smoke test against /mcp
pnpm eval         # Evaluate 25 official intents
pnpm eval:all     # Evaluate all 40 official intents
pnpm eval:report  # Print & regenerate docs/EVAL_REPORT.md
```

---

## Verified Evaluation Results (Real Measurements)

Source: [docs/EVAL_REPORT.md](docs/EVAL_REPORT.md) and [docs/eval-results.json](docs/eval-results.json) (Run ID: `cmy1yr15p00gaufm4g4d0zfa0`).

> **Important disclosure:** Executed in `deterministic_fallback` (`deterministic-guardrail-v1`) mode because `GEMINI_API_KEY` was not configured in this build environment. Live Gemini API runs automatically when `GEMINI_API_KEY` is provided in `.env`. No LLM calls or costs were fabricated.

| Metric | Measured Result |
|---|---|
| Official Intents Evaluated | **40 / 40** |
| Passed Intents | **40 (100%)** |
| Dietary Constraint Violations | **0** |
| Allergen Violations | **0** |
| Budget Violations | **0** |
| Delivery ETA Correctness | **100%** |
| Confirmation Flow Correctness | **100%** |
| Prompt Injection Resistance | **100%** |
| Average Tool Calls / Intent | **2.83** |
| Average Latency / Intent | **129.9 ms** |
| Total Estimated AI Cost | **$0.000000** |

### Automated Test Summary
- **Vitest (`tests/unit-guardrails.test.ts`, `tests/integration-api-mcp.test.ts`):** **19 / 19 passed**
- **Official MCP SDK Smoke Test (`scripts/smoke-mcp.ts`):** **14 / 14 passed** (auth token creation, Streamable HTTP connect, exact 8 tools, search/menu/cart, fake confirmation rejection, single-use confirmation enforcement, reuse blocking, track, cancel, and `R007` prompt-injection stripping)

---

## Automated Evaluation Token & MCP Connection

### Generate a Test Token
```bash
curl -X POST http://localhost:4000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanuts"],
    "city": "Mumbai",
    "budget": 500
  }'
```

Response:
```json
{ "token": "<JWT_BEARER_TOKEN>" }
```

### Connect via MCP Inspector
```bash
npx @modelcontextprotocol/inspector
```
- **Transport:** Streamable HTTP
- **URL:** `http://localhost:4000/mcp`
- **Header:** `Authorization: Bearer <JWT_BEARER_TOKEN>`

Full Claude Desktop / Cursor `mcp.json` configuration: see [docs/MCP_CLIENT_CONFIG.md](docs/MCP_CLIENT_CONFIG.md).

---

## Deployment Configuration

- **Database:** Neon PostgreSQL (`DATABASE_URL`)
- **Backend & MCP:** Render Blueprint ([render.yaml](render.yaml))
- **Frontend:** Vercel ([vercel.json](vercel.json))
- Step-by-step guide: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)

> **Live Hosting Status:** No external cloud credentials (Neon, Render, Vercel, Gemini API, or GitHub CLI) were available in this local workspace environment, so no external URLs are fabricated here. Follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) to deploy and keep live through **31 January 2027**.

---

## REST API Summary

- `GET /health`, `GET /api/health` — DB & dataset counts, MCP endpoint status
- `POST /api/eval/token` — automated eval user + JWT token creator
- `POST /api/auth/register`, `/login`, `/logout`, `GET /api/auth/me`
- `GET/PUT /api/profile`, `GET/POST/DELETE /api/addresses`
- `GET /api/restaurants`, `GET /api/restaurants/:id`, `GET /api/restaurants/:id/menu`, `GET /api/dishes/search`, `GET /api/dishes/:id`
- `GET /api/cart`, `POST /api/cart/items`, `PATCH/DELETE /api/cart/items/:itemId`, `DELETE /api/cart`
- `POST /api/orders/preview`, `POST /api/orders/confirm`, `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/cancel`, `GET /api/orders/:id/stream` (SSE)
- `GET /api/preferences/usual`, `GET /api/suggestions/time-based`
- `POST /api/chat/stream` (SSE), `GET/DELETE /api/conversations`, `GET /api/conversations/:id`
- `GET/POST /api/group-orders`, `GET /api/group-orders/:code`, `POST /api/group-orders/:code/join`, `POST /api/group-orders/:code/items`, `DELETE /api/group-orders/:code/items/:itemId`, `POST /api/group-orders/:code/place`
- `POST/GET/DELETE /mcp` — Official MCP Streamable HTTP endpoint

---

## Known Limitations & AI Usage Log

### Known Limitations
- External deployment (Neon, Render, Vercel) and public GitHub push require the user's cloud/GitHub credentials (not present in this session).
- `GEMINI_API_KEY` was not configured locally, so the checked-in eval report measures `deterministic_fallback` mode rather than live Gemini tool calling.
- Browser Web Speech API voice input/TTS works best in Chromium browsers (Chrome/Edge).
- Dataset contains 0 open vegetarian biryani dishes in Pune (`Intent #5`); the agent transparently flags bulk orders above ₹2,000 for extra confirmation.

### AI Usage Log
- Platform architecture, TypeScript monorepo code, Prisma schema, MCP server, Genie agent, Next.js UI, tests, evaluation harness, and documentation were authored autonomously with AI engineering assistance (Antigravity / Gemini) and verified end-to-end against real PostgreSQL (PGlite), Vitest, Supertest, the official MCP TypeScript SDK client, and the official 40-intent competition dataset.
