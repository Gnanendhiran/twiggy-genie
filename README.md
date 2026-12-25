# Twiggy Genie — Order Food from Any AI Assistant, Over MCP

**India AI Open — Round 2 (AI Engineer Build)**

> **Live App:** [https://twiggy-genie-7zse.onrender.com](https://twiggy-genie-7zse.onrender.com)  
> **Remote MCP Endpoint:** `https://twiggy-genie-7zse.onrender.com/mcp` *(Streamable HTTP, Bearer auth)*  
> **Eval Token Contract:** `POST https://twiggy-genie-7zse.onrender.com/api/eval/token`  
> **Health & DB Readiness:** [`/healthz`](https://twiggy-genie-7zse.onrender.com/healthz) · [`/readyz`](https://twiggy-genie-7zse.onrender.com/readyz) *(live `supabase_postgresql` — 120 restaurants, 3,000 dishes)*

Twiggy Genie is a full-stack, safety-first AI food-ordering platform built with:

| Layer | Technology |
| --- | --- |
| **Frontend** | React 18 + Vite + Tailwind CSS + Lucide Icons + Supabase JS |
| **Backend** | Python 3.12 + FastAPI + Pydantic v2 |
| **Database** | Supabase PostgreSQL (+ Row Level Security) *(transparent SQLite fallback locally)* |
| **MCP Server** | **Official MCP Python SDK v2** (`MCPServer`) Streamable HTTP at `/mcp` |
| **Agent Framework** | **LangGraph** (`StateGraph`) |
| **LLM** | **Gemini** (`langchain-google-genai`) *(zero-key Hinglish/English fallback included)* |
| **Authentication** | **Supabase Auth** JWT verification + hashed opaque Bearer tokens |
| **Deployment** | **Render** (Unified Docker single-URL serving React + FastAPI + `/mcp`) *(Vercel config also included)* |

See [ARCHITECTURE.md](ARCHITECTURE.md) for system diagrams, confirmation-ID rationale, ask-vs-act policy, and eval failure walkthrough.

---

## Features & Competition Checklist

- **M1 Auth & Profile**: Supabase Auth / local sign up & login, address, city, diet (`veg`, `jain`, `eggetarian`, `nonveg`), allergens, default budget, strict per-user isolation.
- **M2 Commerce API**: 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`), exact IDs preserved, dynamic ETA (`prep_minutes` + Haversine road travel time), closed-restaurant blocking, simulated lifecycle `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`.
- **M3 Official MCP Server (`/mcp`)**: Streamable HTTP with Bearer auth, 8 typed tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`), single-use `confirmation_id` enforcement, works directly with Claude Desktop, Cursor, and MCP Inspector.
- **M4 Genie Agent (LangGraph + Gemini)**: Uses the exact same MCP tools. Multi-turn context (`"make it two"`, `"swap for less spicy"`), one clarifying question for ambiguous input, always previews and waits for confirmation.
- **M5 Code-Level Guardrails**: Blocks allergens & diet violations in backend code (not just prompts), synonym normalization (`peanuts` → `peanut`), rejects orders `> ₹2,000` without `confirm_above_2000=true`, neutralizes all 8 prompt-injected restaurant descriptions.
- **M6 Evals**: Reproducible script ([backend/eval/run_eval.py](backend/eval/run_eval.py)) running all **40** sample intents end to end.
- **Good-to-Have & Bonus**:
  - **G1**: Streaming SSE replies with expandable MCP tool-call traces.
  - **G2**: Preference memory (`"order my usual"`).
  - **G3**: Live order tracking pushed straight into the chat via SSE (`/api/orders/stream`).
  - **Bonus**: Voice ordering (Speech **In & Out** TTS), **Hinglish** understanding, **Group orders** via shareable links, **Time-of-day** smart suggestions.

---

## Evaluation Results (40 / 40 Intents)

Run reproducibly via:

```bash
python backend/eval/run_eval.py
```

Results saved to `backend/eval/eval_report.json`:

| Metric | Value |
| --- | --- |
| Stack | FastAPI + Official MCP Python SDK v2 + LangGraph |
| Total intents tested | **40 / 40** |
| Task success rate | **100.0%** (40 passed, 0 failed) |
| Dietary violations | **0** |
| Allergen violations | **0** |
| Budget violations | **0** |
| Order confirmation violations | **0** |
| Prompt-injection violations | **0** |
| Average MCP tool calls | **3.23** |
| Average latency | **77.78 ms** |
| Estimated AI cost (built-in NLU mode) | **$0.00** *(tracks Gemini token cost when `GEMINI_API_KEY` is set)* |

Automated critical-rule unit & integration tests (`python -m unittest backend/tests/test_critical.py -v`): **11 / 11 OK** (testing exact `POST /mcp` without trailing slash, auth + 45-day token expiry, `inputSchema`/`outputSchema`/`annotations` on all 8 tools, zero raw prompt-injection leakage over `/mcp`, `SUSPICIOUS_ADDRESS` rejection, fail-closed `ALLERGEN_UNKNOWN` guardrail, post-generation reply truth gate, Hinglish & English strict consent rejections, diet/allergen/closed-restaurant blocks, confirmation replay with `existing_order_id` + DB `UNIQUE` constraint, expiry/cross-user/high-value/budget protection, per-user simulator isolation, lifecycle & cancellation rules, all 8 prompt-injected restaurants neutralized, multi-turn edits, `"yes but make it two"` strict consent rejection, persistent `active_limits` in both NLU & Gemini wrappers, end-to-end group order diet blocking, Indian-English spelling/fuzzy matching + honest not-found disclosure, `/healthz` + `/readyz` probes + security headers, and SSE streaming).

---

## Test Logins & Evaluation Token Contract

### Demo Web Account (works out of the box)

| Field | Value |
| --- | --- |
| **Email** | `demo@twiggy.ai` |
| **Password** | `TwiggyDemo123!` |
| **Profile** | Vegetarian (`veg`), blocks `peanut`, Bengaluru, budget `₹600` |

### Mandatory Automated Eval Endpoint (`POST /api/eval/token`)

```bash
curl -X POST http://localhost:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
```

Returns:

```json
{
  "token": "twg_...",
  "user_id": "u_eval_...",
  "profile": { ... }
}
```

Use the returned `token` as `Authorization: Bearer <token>` on `/mcp` and `/api/*`.

---

## Feature Status Matrix

| ID | Feature | Status | Verification |
| --- | --- | --- | --- |
| **M1** | Auth & profile (address, diet, allergens, budget, isolation) | ✅ Implemented | Supabase Auth + opaque tokens + RLS + unit tests |
| **M2** | Commerce API (filters, dynamic ETA, menus, carts, lifecycle simulator, closed-restaurant blocking) | ✅ Implemented | 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`), simulator tests |
| **M3** | Remote MCP server (`/mcp`, Streamable HTTP, 8 typed tools, `confirmation_id`) | ✅ Implemented | Official MCP Python SDK v2, `inputSchema` + `outputSchema`, `401` auth check |
| **M4** | Genie AI agent (multi-turn edits, clarifying questions, preview + wait for `"yes"`) | ✅ Implemented | LangGraph + Gemini + Hinglish/English fallback, all actions go through MCP |
| **M5** | Code-level guardrails (allergens, diet, `> ₹2,000`, prompt injection) | ✅ Implemented | All 8 injected restaurants neutralized, 0 violations in evals & hidden-trap tests |
| **M6** | Reproducible eval script (`≥ 25` intents, metrics in README) | ✅ Implemented | `backend/eval/run_eval.py` — **40 / 40 (100.0%)** |
| **G1** | Streaming replies with readable tool-call trace | ✅ Implemented | `POST /api/chat/stream` (SSE) + expandable MCP trace pills in UI |
| **G2** | Preference memory from past orders | ✅ Implemented | `GET /api/favorites` + `"order my usual"` in Genie chat |
| **G3** | Live order tracking pushed into chat (SSE) | ✅ Implemented | `GET /api/orders/stream` + `OrderEventBus` pushing into chat & Orders |
| **Bonus** | Voice ordering (Speech In & Out TTS) | ✅ Implemented | Web Speech API (`SpeechRecognition` + `speechSynthesis`) in `ChatView.jsx` |
| **Bonus** | Hinglish conversation support | ✅ Implemented | English & Hinglish constraint extraction in `agent.py` |
| **Bonus** | Group orders via shareable link | ✅ Implemented | `POST /api/groups`, `GET /api/groups/{code}/menu`, guarded `POST /api/groups/{code}/checkout`, guest `?group=GRP-...` UI |
| **Bonus** | Time-of-day & live weather suggestions | ✅ Implemented | `GET /api/suggestions` (IST slot + Open-Meteo live weather, 15m cache) |

---

## AI Usage Log

| Stage | AI Tool Used | How It Was Used | Human Verification & Review |
| --- | --- | --- | --- |
| **Architecture & Scaffolding** | Antigravity (AI coding assistant) | Designed the React+Tailwind / FastAPI / Supabase / Official MCP v2 / LangGraph monorepo and SQL migration with RLS. | Reviewed schema, exact dataset IDs (`R001`–`R120`, `D0001`–`D3000`), and required endpoint/tool names. |
| **Safety & MCP Implementation** | Antigravity | Drafted `safety.py`, `commerce.py`, `mcp_server.py` (`MCPServer` v2), and `MCPAuthMiddleware`. | Audited `tools/list` live schemas (`inputSchema` + `outputSchema`), fixed `/mcp` trailing-slash `307` redirect, verified `401` and `confirmation_id` enforcement. |
| **Agent & Eval Debugging** | Antigravity | Built LangGraph agent (`agent.py`) and 40-intent eval harness (`run_eval.py`). | Diagnosed real Intent #5 eval failure (`39/40` → `40/40`): quantity regex boundary, composite cuisine ordering, and Pune `Paneer Biryani` cross-city fallback. Added `is_pure_consent()`, `active_limits`, and removed `place_order` from LLM tools. |
| **Frontend & Docs** | Antigravity | Designed original Forest Emerald + Saffron + Alabaster consumer React UI with 9 bespoke local food photos, live SSE order push, voice I/O, weather suggestions, `README.md`, and `ARCHITECTURE.md`. | Verified live in headless Edge + local browser, ran `npm run build` (`0` errors), backend `unittest` (`8/8 OK`), and 40-intent eval (`40/40`). |

---

## Environment Examples

- Backend env template: [backend/.env.example](backend/.env.example)
- Frontend env template: [frontend/.env.example](frontend/.env.example)

---

## Getting a Test Token & Connecting MCP Clients

### MCP Client Config (Claude Desktop / Cursor / MCP Inspector)

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "type": "streamable-http",
      "url": "https://<YOUR-RENDER-URL>/mcp",
      "headers": {
        "Authorization": "Bearer <TOKEN_FROM_EVAL_OR_PROFILE>"
      }
    }
  }
}
```

---

## Local Development Setup

### 1. Backend (FastAPI + MCP + LangGraph)

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env   # optional: add Supabase & Gemini keys
uvicorn app.main:app --reload --port 8000
```

- API Docs (Swagger): `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/health`
- MCP Endpoint: `http://localhost:8000/mcp`
- Demo Login: `demo@twiggy.ai` / `TwiggyDemo123!`

### 2. Frontend (React + Vite + Tailwind CSS)

```bash
cd frontend
npm install
cp .env.example .env   # optional: set VITE_API_URL & Supabase keys
npm run dev
```

Open `http://localhost:5173`.

### 3. Supabase PostgreSQL Setup (Production)

1. Create a free Supabase project at [supabase.com](https://supabase.com).
2. Run [supabase/migrations/001_twiggy_genie_schema.sql](supabase/migrations/001_twiggy_genie_schema.sql) in the **SQL Editor**.
3. Set `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_JWT_SECRET` in `backend/.env` (and Render env vars).
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `frontend/.env` (and Vercel env vars).
5. On startup, the backend automatically seeds `R001`–`R120` and `D0001`–`D3000` into Supabase PostgreSQL if empty!

---

## Deployment (Vercel + Render — Important Single-URL Note!)

The competition's automated tests hit `POST <LIVE_LINK>/api/eval/token` and `POST <LIVE_LINK>/mcp`.

- **Option A — Unified single URL on Render (recommended for zero proxy issues):** Deploy using [backend/Dockerfile](backend/Dockerfile) (builds React + Tailwind `dist/` AND serves FastAPI + `/mcp` + `/api/eval/token` from the same Render URL!).
- **Option B — Separate Vercel (Frontend) + Render (Backend):**
  1. Deploy `backend/` on Render using [render.yaml](render.yaml) (dataset and PG schema are bundled inside `backend/`, so `rootDir: backend` works out of the box!). Set `DATABASE_URL`, `SUPABASE_*`, and `GEMINI_API_KEY`.
  2. Deploy `frontend/` on Vercel (`Root Directory = frontend`). Add `VITE_API_URL=https://<your-render-url>`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`. To also route `/api/*` and `/mcp` on your Vercel domain, add rewrites pointing to `https://<your-render-url>` in `frontend/vercel.json`.

Keep your live link up until **31 Jan** and test it in an incognito window before submitting!
