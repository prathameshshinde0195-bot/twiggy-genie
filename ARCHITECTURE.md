# Twiggy Genie — System Architecture

## 1. High-Level System Architecture

```mermaid
flowchart TB
  subgraph Clients["Clients"]
    WEB["Next.js 15 Web App (apps/web)"]
    EXT["External MCP Clients (Inspector / Claude / Cursor)"]
    EVAL["Evaluation Harness (packages/evaluation)"]
  end

  subgraph Backend["Express 5 Commerce & MCP Server (apps/api)"]
    REST["REST API (/api/*)"]
    EVALTOK["POST /api/eval/token"]
    MCP["Remote MCP Server (/mcp - Streamable HTTP)"]
    SSE["SSE Streams (/api/chat/stream, /api/orders/:id/stream)"]
    SIM["Order Lifecycle Simulator"]
  end

  subgraph Core["Shared Domain & Safety Packages"]
    AGENT["Genie Agent (packages/agent)<br/>Gemini @google/genai + Fallback"]
    MCPLIB["MCP Tool Registry (packages/mcp-server)<br/>Exact 8 Tools + CommerceService"]
    GUARD["Deterministic Guardrails (packages/shared)<br/>Diet / Allergens / Budget / Injection / ETA"]
    ZOD["Zod Schemas (packages/validation)"]
    PRISMA["Prisma Client (packages/database)"]
  end

  DB[("PostgreSQL (Neon Prod / PGlite Local)")]
  LLM["Gemini API (gemini-2.5-flash)"]

  WEB -->|REST + SSE| REST
  WEB -->|SSE Chat| SSE
  EXT -->|Streamable HTTP + Bearer JWT| MCP
  EVAL -->|Eval Harness| AGENT
  EVAL -->|POST /api/eval/token| EVALTOK

  REST --> ZOD --> MCPLIB
  SSE --> AGENT
  AGENT -->|Function Calling| LLM
  AGENT -->|Exact Same 8 Tools| MCPLIB
  MCP --> MCPLIB
  MCPLIB --> GUARD
  MCPLIB --> PRISMA --> DB
  SIM --> PRISMA
  SIM -->|order:update| SSE
```

## 2. Database Entity-Relationship Diagram

```mermaid
erDiagram
  User ||--o| UserProfile : has
  User ||--o{ Address : saves
  User ||--o| Cart : owns
  User ||--o{ Order : places
  User ||--o{ OrderConfirmation : owns
  User ||--o{ UserPreference : remembers
  User ||--o{ ToolExecutionLog : triggers
  User ||--o{ Conversation : starts
  User ||--o{ GroupOrder : creates
  User ||--o{ GroupOrderMember : joins

  Restaurant ||--o{ Dish : serves
  Restaurant ||--o{ Cart : active_for
  Restaurant ||--o{ Order : fulfills

  Cart ||--o{ CartItem : contains
  Cart ||--o{ OrderConfirmation : snapshots
  Dish ||--o{ CartItem : referenced_by
  Dish ||--o{ OrderItem : referenced_by

  Order ||--o{ OrderItem : contains
  Order ||--o{ OrderStatusHistory : tracks
  OrderConfirmation ||--o| Order : authorizes

  Conversation ||--o{ Message : logs

  GroupOrder ||--o{ GroupOrderMember : includes
  GroupOrder ||--o{ GroupOrderItem : holds
```

## 3. Authentication & Automated Evaluation Token Flow

```mermaid
sequenceDiagram
  participant Client as Web App / Evaluator
  participant API as Express API
  participant DB as PostgreSQL

  alt Interactive Auth
    Client->>API: POST /api/auth/register or /login
    API->>DB: Verify / store bcrypt password hash
    API-->>Client: { token (JWT), user }
  else Automated Evaluation
    Client->>API: POST /api/eval/token { diet, allergens, city, budget }
    API->>DB: Create isolated User + UserProfile + Address + Cart
    API-->>Client: { token (JWT) }
  end

  Client->>API: /mcp or /api/* (Authorization: Bearer TOKEN)
  API->>API: Verify JWT signature & expiry, bind req.userId
```

## 4. Server-Side Confirmation Security Flow

```mermaid
sequenceDiagram
  participant User as User / External MCP Client
  participant MCP as MCP Server (/mcp)
  participant DB as PostgreSQL (Transaction)

  User->>MCP: add_to_cart(dish_id, qty)
  MCP->>DB: Validate isOpen + diet + allergens
  MCP->>DB: Increment cart.version & invalidate unused confirmations

  User->>MCP: preview_order()
  MCP->>DB: Revalidate all cart items + calculate DB prices & ETA
  MCP->>DB: Store OrderConfirmation (conf_cryptoRand, cartHash, cartVersion, expiresAt +10m)
  MCP-->>User: { confirmationId, pricing, eta, requiresDoubleConfirm }

  Note over User,MCP: Any cart mutation invalidates confirmationId immediately!

  User->>MCP: place_order(confirmation_id, high_value_confirmed?)
  MCP->>DB: BEGIN TRANSACTION
  MCP->>DB: Check exists + owner==userId + unused + not invalidated + not expired
  MCP->>DB: Verify cart.version & SHA-256 cartHash match live cart
  MCP->>DB: Revalidate restaurant.isOpen + diet + allergens + DB totals
  MCP->>DB: If total > ₹2000 require high_value_confirmed == true
  MCP->>DB: Atomically mark usedAt = NOW(), create Order, clear Cart
  MCP->>DB: COMMIT
  MCP-->>User: { orderNumber, status: PLACED, pricing, eta }
```

## 5. Deterministic Safety Guardrail Flow

```mermaid
flowchart LR
  REQ["Search / Menu / Add / Preview / Place"] --> D["Diet Check<br/>(veg / jain / eggetarian / nonveg)"]
  D --> A["Allergen Check<br/>(normalized synonyms + name cross-check + fail-closed)"]
  A --> O["Restaurant Open Check<br/>(block closed IDs e.g. R013)"]
  O --> B["Budget & High-Value Check<br/>(warn > budget, block > ₹2000 w/o double confirm)"]
  B --> P["Prompt Injection Filter<br/>(sanitize untrusted descriptions, wrap in untrusted_data tags)"]
```

## 6. Order Lifecycle & SSE Streaming

```mermaid
stateDiagram-v2
  [*] --> PLACED
  PLACED --> ACCEPTED
  ACCEPTED --> PREPARING
  PREPARING --> OUT_FOR_DELIVERY
  OUT_FOR_DELIVERY --> DELIVERED
  PLACED --> CANCELLED : User cancels
  ACCEPTED --> CANCELLED : User cancels
  DELIVERED --> [*]
  CANCELLED --> [*]
```

## 7. Agent Orchestration (Genie)

1. `runGenieTurn` loads conversation history & persistent `ConversationConstraints` for the authenticated user.
2. When `GEMINI_API_KEY` is configured, `runGeminiAgent` invokes `@google/genai` (`gemini-2.5-flash`) with native function declarations generated directly from `MCP_TOOL_DEFINITIONS`.
3. When `GEMINI_API_KEY` is absent (or temporarily unreachable), `runFallbackAgent` uses deterministic NLU constraint extraction and invokes the **exact same** `executeMcpTool()` functions — transparently reporting `mode: "deterministic_fallback"` and `estimatedCostUsd: 0`.
4. Tool inputs/outputs are redacted and logged in `ToolExecutionLog` and streamed live via SSE (`tool_start`, `tool_end`, `cards`, `token`, `done`).

## 8. Technology Trade-offs

| Decision | Choice | Rationale |
|---|---|---|
| Shared service layer | `CommerceService` inside `packages/mcp-server` | Eliminates drift between REST API, MCP server, and Genie Agent. |
| Transport | Streamable HTTP stateless `/mcp` | Scales horizontally on Render, works cleanly with MCP Inspector & curl without sticky sessions. |
| Local DB | PGlite + `PGLiteSocketServer` | True PostgreSQL wire protocol for Prisma with zero Docker setup; Neon Postgres in production. |
| Safety Enforcement | Deterministic TypeScript + DB transactions | Zero reliance on LLM compliance for dietary, allergen, budget, injection, or confirmation security. |
| Pricing & ETA | Haversine × 1.25 urban road factor + DB prices | Reproducible, auditable, tamper-proof totals & delivery times. |
