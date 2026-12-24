# Deployment Guide (Neon + Render + Vercel)

## 1. Database — Neon PostgreSQL
1. Create a free project on [Neon](https://neon.tech).
2. Copy the pooled connection string (`DATABASE_URL`).
3. Push schema & import the official 120 restaurants + 3,000 dishes:
   ```bash
   DATABASE_URL="postgresql://..." pnpm db:push
   DATABASE_URL="postgresql://..." pnpm db:seed
   ```

## 2. Backend & Remote MCP Server — Render
1. Push this repository to a **public** GitHub repo.
2. On [Render](https://render.com), click **New → Blueprint** and select this repo (uses `render.yaml`).
3. Configure environment variables:
   - `DATABASE_URL` = your Neon PostgreSQL URL
   - `GEMINI_API_KEY` = your Google AI Studio Gemini API key
   - `CORS_ORIGINS` = `https://<your-vercel-app>.vercel.app,http://localhost:3000`
4. Verify after deploy:
   - `GET https://<render-url>/health` → confirms `restaurants: 120`, `dishes: 3000`, `mcpEndpoint: "/mcp"`.
   - `POST https://<render-url>/api/eval/token` → returns `{ "token": "..." }`.
   - `POST https://<render-url>/mcp` with `Authorization: Bearer <TOKEN>` → MCP Streamable HTTP active.

## 3. Frontend — Vercel
1. On [Vercel](https://vercel.com), import this GitHub repo.
2. Set Root Directory to `.` (uses `vercel.json`) or `apps/web`.
3. Add environment variable:
   - `NEXT_PUBLIC_API_URL` = `https://<your-render-service>.onrender.com`
4. Deploy and open in an incognito window to verify login, chat SSE, cart, checkout, tracking, and group orders.

> **Availability reminder:** Keep Neon, Render, and Vercel deployments active through **31 January 2027** for Round 2 evaluation.
