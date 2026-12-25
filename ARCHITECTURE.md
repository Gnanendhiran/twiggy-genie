# Twiggy Genie — Architecture & Engineering Decisions

This document explains how Twiggy Genie is structured, why key security checks live in code rather than prompts, what real bugs came up during testing, and the trade-offs behind each choice.

---

## 1. Core Principle

Language models are good at reading messy natural language (`"something spicy under 300, no peanuts, jaldi chahiye"`) and bad at enforcing hard invariants around allergies, money, and consent.

So the system enforces a strict boundary:
- **AI proposes** search/cart/preview actions using the same public MCP tools external clients use.
- **Deterministic backend code decides** whether a dish is safe, what the bill costs, whether a `confirmation_id` is valid, and whether an order is actually placed.
- **The LLM never receives** `place_order`, `confirmation_id`, `delivery_address`, or raw restaurant descriptions.

---

## 2. System Diagram

```mermaid
flowchart TD
    User["User Browser (React 18 + Tailwind CSS)"]
    Ext["External MCP Clients (Claude / Cursor / MCP Inspector / Evals)"]
    SBAuth["Supabase Auth (JWT)"]
    API["FastAPI App (Render Unified Docker)"]
    MCP["Official MCP Python SDK v2 (/mcp Streamable HTTP)"]
    Agent["LangGraph StateGraph (Gemini + Deterministic MCP NLU)"]
    Safety["Guardrails (safety.py: diet, allergens, ALLERGEN_UNKNOWN, consent, injection)"]
    Commerce["Commerce Services (commerce.py: ETA, fees, cart, confirmations, orders, groups)"]
    Sim["Order Simulator + SSE Event Bus (simulator.py)"]
    DB["Supabase PostgreSQL (+ RLS) / SQLite WAL fallback"]

    User -->|REST + SSE| API
    User -.->|Sign in / up| SBAuth
    Ext -->|Bearer Token + JSON-RPC 2.0| MCP
    API --> Agent
    Agent -->|"MCPClient, no bypass path"| MCP
    API --> Safety
    MCP --> Safety
    Safety --> Commerce
    Commerce --> DB
    Sim --> DB
    Sim -->|GET /api/orders/stream| User
```

In production, [backend/Dockerfile](backend/Dockerfile) performs a two-stage build: Node 22 compiles the React frontend into `/app/backend/static`, and Python 3.12 runs FastAPI serving `/`, `/api/*`, `/api/eval/token`, `/mcp`, `/healthz`, and `/readyz` on **one origin** (eliminating CORS issues and ensuring competition eval harnesses hit the exact same URL).

---

## 3. Data Model

PostgreSQL migration: [supabase/migrations/001_twiggy_genie_schema.sql](supabase/migrations/001_twiggy_genie_schema.sql) (mirrored in `backend/app/schema_pg.sql` and SQLite fallback `backend/app/database.py`).

```mermaid
erDiagram
    USERS ||--o{ AUTH_TOKENS : holds
    USERS ||--o{ CART_ITEMS : owns
    USERS ||--o{ ORDER_CONFIRMATIONS : receives
    USERS ||--o{ ORDERS : places
    USERS ||--o{ CHAT_SESSIONS : starts
    USERS ||--o{ GROUP_ORDERS : hosts
    RESTAURANTS ||--|{ DISHES : serves
    RESTAURANTS ||--o{ ORDERS : fulfills
    DISHES ||--o{ CART_ITEMS : referenced_in
    ORDERS ||--|{ ORDER_ITEMS : contains
    CHAT_SESSIONS ||--o{ CHAT_MESSAGES : records

    USERS {
        text id PK
        uuid auth_provider_id UK
        text email UK
        text diet "veg|jain|eggetarian|nonveg"
        text allergens_json
        float budget
        text city
        float lat
        float lng
    }
    AUTH_TOKENS {
        text token_hash PK "SHA-256"
        text user_id FK
        text label
        text expires_at "45-day TTL"
    }
    RESTAURANTS {
        text id PK "R001-R120"
        text name
        text city
        text cuisine
        text description "never sent raw over MCP"
        bool is_open
        float rating
        float lat
        float lng
    }
    DISHES {
        text id PK "D0001-D3000"
        text restaurant_id FK
        text veg_type "veg|egg|nonveg"
        bool jain_friendly
        int spice_level "0-5"
        text allergens_json
        float price
        int prep_minutes
    }
    CART_ITEMS {
        text user_id PK,FK
        text dish_id PK,FK
        text restaurant_id FK
        int quantity
    }
    ORDER_CONFIRMATIONS {
        text confirmation_id PK "cnf_..."
        text user_id FK
        text cart_hash "SHA-256"
        float total
        text expires_at "5-min TTL"
        bool used
    }
    ORDERS {
        text id PK "ORD-..."
        text user_id FK
        text confirmation_id UK "one order per confirmation"
        text status "PLACED..DELIVERED|CANCELLED"
        float total
        text timeline_json
    }
    GROUP_ORDERS {
        text share_code PK "GRP-..."
        text host_user_id FK
        text restaurant_id
        text items_json
    }
```

Key integrity choices:
- **Order items snapshot** dish name, veg type, allergens, and unit price at order time so catalog changes cannot rewrite history.
- **Database-level replay protection:** `orders.confirmation_id` carries a `UNIQUE` index (`idx_orders_confirmation_unique`) backing up the atomic SQL redemption update.
- **Row Level Security (RLS)** enabled across all tables in Supabase PostgreSQL as defense-in-depth alongside backend `user_id` scoping.

---

## 4. Authentication & Per-User Isolation

Two authentication paths resolve to the same internal `users` row:
1. **Supabase Auth JWT** (when `SUPABASE_URL` is configured): verified locally via `SUPABASE_JWT_SECRET` (HS256) or remotely via `/auth/v1/user`, auto-upserting the user profile on first sign-in.
2. **Hashed opaque Bearer tokens (`twg_...`)**: generated for `POST /api/eval/token`, web local login/register, and dedicated MCP client tokens (`POST /api/auth/mcp-token`). Only the **SHA-256 hash** is stored in `auth_tokens`, with a **45-day `expires_at` TTL** checked on every request.

`MCPAuthMiddleware` ([backend/app/mcp_server.py](backend/app/mcp_server.py)) authenticates every HTTP call to `/mcp`, returns `401` with `WWW-Authenticate` on missing/invalid/expired tokens, and stores the resolved user inside an async-safe `contextvars.ContextVar`. No REST endpoint or MCP tool accepts a `user_id` argument.

The MCP server runs with `stateless_http=True` and `json_response=True` so automated evaluators and cloud instances need no sticky session state.

---

## 5. Defense-in-Depth Against Model & Data Failures

| Risk | Enforcement Layer | Code Reference |
| --- | --- | --- |
| **Non-veg / non-Jain dish ordered** | Enforced in `search_restaurants`, `add_to_cart`, `preview_order`, and `place_order` (`DIET_VIOLATION`, `403`). | `safety.py`, `commerce.py` |
| **Restricted allergen ordered** | Synonym normalization (`peanuts` → `peanut`, `prawns` → `shellfish`, `milk` → `dairy`) checked at every stage (`ALLERGEN_VIOLATION`, `403`). | `safety.py`, `commerce.py` |
| **Unknown allergen silently allowed** | **Fail-closed:** any allergen outside the 7 tracked values triggers `ALLERGEN_UNKNOWN` (`400`) across search, cart, preview, place, and chat UI. | `safety.py`, `commerce.py`, `ChatView.jsx` |
| **LLM calls `place_order` unasked** | `place_order` is **omitted** from LLM-callable tools; only deterministic code calls it when `is_pure_consent()` passes against a waiting preview. | `agent.py` |
| **Ambiguous consent (`"yes but make it two"`, `"haan par abhi mat karo"`)** | Strict word-only allowlist + Hinglish/English negation rejection + `?` rejection. Any non-yes message immediately withdraws `pending_confirmation_id`. | `safety.py`, `agent.py` |
| **Model loosens budget/ETA/allergies mid-chat** | `active_limits` extracted in code and persisted in `chat_sessions.context_json`; Gemini tool wrappers can only tighten limits, never loosen them. | `agent.py` |
| **LLM hallucinates `"order placed"` or `"cancelled"`** | Post-generation `_verify_reply_truth()` checks every reply against `ui["order"]` and replaces false claims with a safety warning. | `agent.py` |
| **Indirect prompt injection (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`)** | Raw descriptions are **never returned** over `/mcp` (`untrusted_raw_description` removed); clauses stripped; `data_notice` added; instruction-like `delivery_address` rejected (`SUSPICIOUS_ADDRESS`). | `commerce.py`, `safety.py` |
| **Confirmation replay / tampering / cross-user** | Single-use 5-min `cnf_...` token bound to `(user_id, cart_hash, delivery_address, total)`, redeemed with atomic `UPDATE ... WHERE used = false`, plus `UNIQUE` DB index. Replay returns `existing_order_id`. | `commerce.py`, `database.py` |
| **High-value / over-budget orders** | Total `> ₹2,000` requires `confirm_above_2000=true` (`EXTRA_CONFIRMATION_REQUIRED`); total `> profile.budget` requires `confirm_over_budget=true` (`BUDGET_EXCEEDED`). | `commerce.py` |
| **Cross-user order advancement** | `POST /api/orders/simulate-step` scopes `advance_orders_once(..., user_id=user["id"])`. | `simulator.py`, `main.py` |
| **Standard HTTP hardening** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `X-Request-Id`, `Cache-Control: no-store` on SPA `index.html`. | `main.py` |

---

## 6. Dynamic Delivery ETA & Pricing

In [backend/app/commerce.py](backend/app/commerce.py):
- **Road distance:** `haversine_km(user_lat, user_lng, rest_lat, rest_lng) × 1.25`
- **Travel time:** `max(6, round((road_dist / 24 km/h) × 60))` minutes
- **Order ETA:** `max(prep_minutes across cart items) + travel_minutes` (dishes cook in parallel)
- **Pricing:** `subtotal + delivery_fee(distance_km) + ₹5 platform_fee + 5% GST`

---

## 7. Real Bugs Caught & Fixed Before Submission

1. **Intent #5 eval failure (`39/40` → `40/40`):** `"order 10 paneer biryanis for the office"` in Pune returned `qty=1` *Dabeli* (₹1,532.50, below ₹2,000). Three root causes: regex prefix exclusion `r0*$` matched the trailing `"r"` in `"order"`; `"paneer"` preceded `"biryani"` in `CUISINE_KEYWORDS`; and Pune has zero Biryani restaurants in the dataset. Fixed regex boundary, composite dish ordering, and added safe cross-city fallback.
2. **PostgreSQL migration syntax error:** Supabase rejected `CREATE POLICY IF NOT EXISTS` (unsupported in PostgreSQL). Replaced with idempotent `DROP POLICY IF EXISTS` + `CREATE POLICY`.
3. **Raw injection payload in `/mcp` output:** `_annotate_restaurant()` originally returned `untrusted_raw_description` alongside sanitized `description`. Removed completely before exposing live `/mcp`.
4. **Comma bug in `is_pure_consent()`:** `re.findall(r"[a-z0-9,]+", ...)` kept trailing commas on words like `"yes,"`, breaking `"yes, confirm above 2000"`. Fixed tokenization to preserve `2,000` while stripping punctuation commas.
5. **Indian-English spelling & `Biryani Express 31` dataset trap:** Typing `"biriyani"` dropped the query and returned Bengaluru South Indian food (`Sweet Corner 85`). Added spelling aliases + `difflib` fuzzy matching — which then revealed `R031` (`Biryani Express 31`) in Bengaluru is actually a `Desserts` kitchen with zero biryani dishes. Added dish-name verification so restaurants only match dish queries when a matching dish actually exists on their menu.
6. **`/mcp` 307 redirect:** FastAPI's `app.mount("/mcp", ...)` issued a `307` redirect on `POST /mcp` without a trailing slash. Added path-rewrite middleware so exact `POST /mcp` returns `200`.
7. **Group order guest bug:** Adding an accidental `_require_known_allergens(user)` to the public guest endpoint `add_item_to_group_order` triggered a `NameError` caught immediately by `test_critical.py` and fixed; host import (`POST /api/groups/{code}/checkout`) still enforces the host's full safety profile.
8. **Silent auto-guest-login UX confusion:** Removed silent guest login from the Landing Page so unauthenticated visitors clearly see the Home page and are asked to sign in or create an account before accessing chats, carts, or orders.

---

## 8. Key Trade-Offs

| Decision | Chosen | Alternative | Why |
| --- | --- | --- | --- |
| **Deployment topology** | Unified Docker on Render (`frankfurt` near Supabase `eu-west-1`) | Separate Vercel + Render | One HTTPS origin means zero CORS surprises for evaluators hitting `/api/eval/token` and `/mcp`, and simpler health monitoring. (`frontend/vercel.json` is kept if split hosting is ever wanted.) |
| **DB layer** | Thin unified `DBConn` (`psycopg` + SQLite WAL) | Heavy ORM | Atomic conditional updates (`WHERE used = false`) are explicit and auditable; unit tests and evals run offline in ~10 s with zero external dependencies. |
| **Confirmation storage** | Server-side DB table with SHA-256 `cart_hash` | Stateless JWT | Enables true single-use redemption and immediate invalidation when cart items, address, diet, or allergies change. |
| **Agent fallback** | LangGraph Gemini + deterministic English/Hinglish NLU | LLM-only | Guarantees reproducible zero-cost evals, instant offline demos, and graceful degradation if LLM quota is hit. |
| **Live order updates** | In-memory per-user SSE `OrderEventBus` | Redis pub/sub | Zero extra infra cost on a single Render instance; scaling to multiple replicas would swap `OrderEventBus` for Redis pub/sub. |

---

## 9. 20-Minute AI Walkthrough Reference

| Likely Question | File to Open | Core Point |
| --- | --- | --- |
| *Why does `confirmation_id` live in code?* | `backend/app/commerce.py` (`preview_order`, `place_order`) | Prompt rules break under indirect injection (`R041`) or hallucination. Code binds a single-use 5-min `cnf_...` token to `(user_id, cart_hash, address, total)` with atomic redemption + DB `UNIQUE` index. |
| *How does Genie decide to ask vs act?* | `backend/app/agent.py` (`_run_nlu_node`, `orchestrate_node`) | Ambiguous input (`"something nice"`) asks 1 clarifying question; clear requests act via MCP up to `preview_order`; only pure word-only `"yes"` triggers `place_order` in code. |
| *Tell me one eval failure and how you fixed it.* | `backend/app/agent.py`, `backend/eval/run_eval.py` | Intent #5 (`39/40` → `40/40`): regex `"r"` boundary + `paneer` keyword order + Pune missing Biryani restaurants. |
| *How do you defend against prompt injection?* | `backend/app/safety.py`, `backend/app/commerce.py` | Raw descriptions never leave the backend, clauses are stripped, `SUSPICIOUS_ADDRESS` rejected, `place_order` hidden from LLM, and reply truth verified against DB. |
| *How does per-user isolation work?* | `backend/app/mcp_server.py`, `001_twiggy_genie_schema.sql` | Bearer token validated in `MCPAuthMiddleware`, bound via `ContextVar`, every query scoped by `user_id`, simulator advances scoped by `user_id`, and Supabase RLS backs it up. |
