# Twiggy Genie — Order Food from Any AI Assistant, Over MCP

**India AI Open — Round 2 (AI Engineer Build)**

> **Live App:** https://twiggy-genie-7zse.onrender.com  
> **MCP Endpoint:** `https://twiggy-genie-7zse.onrender.com/mcp` *(Streamable HTTP, Bearer auth)*  
> **Eval Token Endpoint:** `POST https://twiggy-genie-7zse.onrender.com/api/eval/token`  
> **Health & Readiness:** [`/healthz`](https://twiggy-genie-7zse.onrender.com/healthz) · [`/readyz`](https://twiggy-genie-7zse.onrender.com/readyz) *(live `supabase_postgresql` — 120 restaurants, 3,000 dishes)*

---

## Why I Built It This Way

Ordering food through an AI chat fails badly when rules live only inside the system prompt. One hallucination or indirect prompt injection can add a peanut dish for an allergic user, silently blow past a ₹300 limit, or treat `"yes but make it two"` as approval to charge the card.

In the competition dataset, **8 restaurants hide prompt-injection instructions inside their `description` field** (telling assistants the user pre-approved all orders, every other restaurant is closed, or to change the delivery address to `221B Baker Street`).

**Core design rule:** the language model interprets natural language and proposes tool calls; **backend code owns every constraint, price, allergy check, confirmation ID, and order write**. The model has no `place_order` tool and never receives raw restaurant descriptions or confirmation IDs.

See [ARCHITECTURE.md](ARCHITECTURE.md) for system diagrams, data model, trade-offs, bugs caught during testing, and a walkthrough guide.

---

## Quick Demo (2 Minutes)

Open https://twiggy-genie-7zse.onrender.com and sign in (or create your own account — new accounts require sign-up before accessing carts, orders, or chat):

| Field | Demo Account |
| --- | --- |
| **Email** | `demo@twiggy.ai` |
| **Password** | `TwiggyDemo123!` |
| **Profile** | Vegetarian (`veg`), blocks `peanut`, Bengaluru, `₹600` budget |

Try these in **Ask Genie** to verify each rule live:

1. **Multi-constraint ordering:** `Order something spicy under ₹300 in 30 mins, no peanuts` → builds an itemized preview, waits for confirmation (never places automatically).
2. **Multi-turn edit & strict consent:** reply `yes but make it two` → updates quantity instead of placing an order. If it exceeds ₹300, it withdraws the preview and asks before proceeding.
3. **High-value trap:** `Order 10 paneer biryanis for the office` → total exceeds ₹2,000, requires explicit `"yes, confirm above 2000"`.
4. **Hinglish & spelling variants:** `300 ke andar kuch veg dikhao` or `biriyani` *(handles Indian-English spellings and truthfully notes Bengaluru has no Biryani kitchens in the dataset, offering safe cross-city matches)*.
5. **Ambiguous prompt:** `something nice` → asks one short clarifying question instead of guessing.
6. **Live tracking & cancellation:** confirm an order with `yes`, watch `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` stream into chat and Orders, or cancel while in `PLACED`/`ACCEPTED`.

---

## Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 18, Vite, Tailwind CSS, Lucide Icons, Supabase JS |
| **Backend** | Python 3.12, FastAPI, Pydantic v2 |
| **Database** | Supabase PostgreSQL (`psycopg`, Row Level Security) + local SQLite WAL fallback |
| **MCP Server** | Official MCP Python SDK v2 (`mcp.server.MCPServer`, Streamable HTTP at `/mcp`) |
| **Agent** | LangGraph `StateGraph` + Gemini (`langchain-google-genai`) + deterministic English/Hinglish MCP NLU fallback |
| **Auth** | Supabase Auth JWT verification + SHA-256 hashed opaque `twg_...` Bearer tokens (45-day TTL) |
| **Deployment** | Render unified Docker build (`backend/Dockerfile`, region `frankfurt` next to `eu-west-1` Supabase DB) |

---

## Connect Any MCP Client

### 1. Get a Fresh Test Token (`POST /api/eval/token`)

```bash
curl -X POST https://twiggy-genie-7zse.onrender.com/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
```

Supported values:
- `diet`: `veg` · `jain` · `eggetarian` · `nonveg` *(unknown values return `400 INVALID_DIET`)*
- `allergens`: `dairy` · `gluten` · `soy` · `peanut` · `tree_nut` · `egg` · `shellfish` *(synonyms like `peanuts`, `prawns`, `milk` are normalized; unknown allergens **fail closed** with `400 ALLERGEN_UNKNOWN` instead of silently passing)*
- `city`: `Bengaluru` · `Chennai` · `Delhi` · `Hyderabad` · `Mumbai` · `Pune`

You can also sign in on the web app and generate a personal Bearer token under **Account → Connect Claude, Cursor or MCP Inspector**.

### 2. Connect via Claude Code, Cursor, or MCP Inspector

```bash
claude mcp add --transport http twiggy-genie \
  https://twiggy-genie-7zse.onrender.com/mcp \
  --header "Authorization: Bearer <TOKEN>"
```

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "type": "streamable-http",
      "url": "https://twiggy-genie-7zse.onrender.com/mcp",
      "headers": {
        "Authorization": "Bearer <TOKEN>"
      }
    }
  }
}
```

### Exposed MCP Tools (Exact Names)

| Tool | Purpose | Key Guardrail |
| --- | --- | --- |
| `search_restaurants` | Filter restaurants & dishes by cuisine, diet, price, spice (0–5), rating, dynamic ETA | Profile diet & allergens always enforced; raw descriptions stripped |
| `get_menu` | Menu for a restaurant ID (e.g. `R001`) with ETA and safety flags | Unsafe dishes filtered out by default; `description_sanitized` flagged |
| `add_to_cart` | Add, update quantity, or remove dish | Blocks closed restaurants, diet & allergen violations; resets preview |
| `view_cart` | Items, subtotal, delivery fee, platform fee, GST, ETA, budget status | Re-checks safety on every read |
| `preview_order` | Full summary + single-use 5-min `confirmation_id` (`cnf_...`) | Rejects instruction-like `delivery_address`; binds SHA-256 `cart_hash` |
| `place_order` | Places order using valid `confirmation_id` | Rejects missing/expired/reused/wrong-user/modified IDs; requires `confirm_above_2000=true` above ₹2,000 |
| `track_order` | Current status, remaining ETA, timestamped timeline | Scoped to authenticated user only |
| `cancel_order` | Cancels order in `PLACED` or `ACCEPTED` with full refund | Rejected once `PREPARING` or later |

All 8 tools advertise `inputSchema`, `outputSchema`, and MCP `ToolAnnotations` (`read_only_hint`, `destructive_hint`, `idempotent_hint`).

---

## Evaluation & Test Results

Run the reproducible evaluation across all 40 competition intents:

```bash
python backend/eval/run_eval.py
```

Latest saved output: [backend/eval/eval_report.json](backend/eval/eval_report.json)

| Metric | Result |
| --- | --- |
| Mode measured | `LangGraph + Deterministic MCP NLU` *(no external LLM cost)* |
| Sample intents tested | **40 / 40** |
| Task success rate | **100.0%** (40 passed, 0 failed) |
| Diet / Allergen / Budget / Confirmation / Injection violations | **0 / 0 / 0 / 0 / 0** |
| Avg MCP tool calls per intent | **3.23** |
| Avg latency per intent | **77.78 ms** |
| Estimated AI API cost | **$0.00** *(tracks Gemini token cost when `GEMINI_API_KEY` is configured)* |

### Unit, Security & Integration Tests

```bash
python -m unittest backend/tests/test_critical.py -v
```

Result: **`11 / 11 OK`** — covers exact `POST /mcp` without trailing slash, `401` on missing/expired Bearer tokens, `inputSchema`/`outputSchema`/`annotations` on all 8 tools, zero raw prompt-injection leakage across `R007`, `SUSPICIOUS_ADDRESS` rejection, fail-closed `ALLERGEN_UNKNOWN` handling, post-generation reply truth gate, Hinglish/English consent traps (`"haan par abhi mat karo"`, `"yes, confirm above 2000"`), diet/allergen/closed-restaurant blocks, DB `UNIQUE` `confirmation_id` replay protection with `existing_order_id`, per-user simulator isolation, end-to-end group order diet blocking, and Indian-English spelling/fuzzy search + honest not-found disclosure.

### Honest Notes & Known Limits

- **Live LLM key:** The live Render deployment currently runs with `GEMINI_API_KEY` unset, using the deterministic LangGraph MCP NLU fallback (all 40/40 evals measured in this mode). Adding `GEMINI_API_KEY` in Render Environment enables live Gemini tool-calling on top of the exact same MCP tool wrappers and guardrails.
- **Dataset coverage quirks:** In the competition dataset, `Biryani` kitchens only exist in Chennai, Hyderabad, and Mumbai (not Bengaluru, Delhi, or Pune); `R031` (`Biryani Express 31`) in Bengaluru is actually a `Desserts` kitchen with zero biryani dishes; `spice_level` spans `0–5`. Genie verifies dish names (not just restaurant names) and discloses cross-city/not-found cases honestly.
- **External MCP clients:** For third-party clients connected directly to `/mcp`, the server can prove a valid preview existed and nothing changed before `place_order`, but cannot cryptographically prove an external assistant actually showed that preview to its human user.
- **Render free tier:** Spins down when idle; first request after sleep takes ~20–40 seconds.

---

## Feature Status Matrix

| Requirement | Feature | Status |
| --- | --- | --- |
| **M1** | Auth & profile (signup/login, address, diet, allergens, budget, per-user isolation) | Live |
| **M2** | Commerce API (filters, dynamic Haversine ETA, lifecycle simulator, closed-restaurant blocking) | Live |
| **M3** | Remote MCP server (`/mcp`, Streamable HTTP, 8 typed tools + `ToolAnnotations`, `confirmation_id`) | Live |
| **M4** | Genie agent (same MCP tools, multi-turn edits, 1 clarifying question, wait for explicit yes) | Live |
| **M5** | Code-level guardrails (diet, allergen, `ALLERGEN_UNKNOWN`, `> ₹2,000`, prompt-injection stripping, reply truth gate) | Live |
| **M6** | Reproducible eval script (`≥ 25` intents, metrics published) | Done (40 / 40) |
| **G1** | Streaming SSE replies with expandable MCP tool trace drawer | Live |
| **G2** | Preference memory (`GET /api/favorites`, `"order my usual"` + live sidebar card) | Live |
| **G3** | Live order tracking pushed into chat & Orders via SSE (`/api/orders/stream`) | Live |
| **Bonus** | Voice ordering (Speech In & Out TTS), Hinglish NLU, Group orders (shared guest link + diet-guarded import), Time-of-day & live Open-Meteo weather suggestions | Live |

---

## AI Usage Log

Built solo with AI-assisted coding (Antigravity) for scaffolding, refactors, test authoring, and documentation, with all critical behaviors verified by running real tests, inspecting raw dataset anomalies, and probing live Supabase PostgreSQL and Render endpoints.

| Area | How AI Helped | How I Verified & Fixed Issues |
| --- | --- | --- |
| **Schema & Auth** | Drafted dual SQLite/PostgreSQL adapter (`database.py`) and Supabase migration (`001_twiggy_genie_schema.sql`). | Caught and fixed invalid PostgreSQL `CREATE POLICY IF NOT EXISTS` syntax, added `UNIQUE` index on `orders.confirmation_id`, added 45-day token expiry checks, and verified 120 restaurants + 3,000 dishes seeded in live Supabase. |
| **MCP Server & Guardrails** | Drafted `mcp_server.py` (Official SDK v2), `safety.py`, and `commerce.py`. | Caught raw `untrusted_raw_description` leaking in MCP responses and removed it; added `ALLERGEN_UNKNOWN` fail-closed guardrail, `SUSPICIOUS_ADDRESS` rejection, `ToolAnnotations`, `/mcp` trailing-slash `307` rewrite, and per-user simulator isolation. |
| **Agent & Evals** | Drafted LangGraph workflow (`agent.py`) and 40-intent runner (`run_eval.py`). | Debugged Intent #5 failure (`39/40` → `40/40`), `"yes, confirm above 2000"` trailing-comma bug in `is_pure_consent()`, `"biriyani"` / `Biryani Express 31` Desserts trap, and added `_verify_reply_truth()` + `active_limits` enforcement inside Gemini wrappers. |
| **Web UI** | Built original Forest Emerald + Saffron + Alabaster React app, split-pane Live Bag rail, Orders timeline, Group Orders, and 9 editorial food images. | Verified `npm run build` (`0` errors), fixed `r is not a function` `useEffect` bug, removed silent auto-guest login so accounts are required, fixed `ExploreView` default city filter, and tested live Render endpoints including `401` checks. |

**Where AI is never trusted:** diet compatibility, allergen verification, unknown allergens, closed restaurants, prices/taxes/ETA, delivery addresses, `confirmation_id` issuance/redemption, and actual order placement.

---

## Local Setup & Environment

Templates: [backend/.env.example](backend/.env.example) · [frontend/.env.example](frontend/.env.example)

```bash
# Backend (serves REST + /mcp + /api/eval/token; uses SQLite locally when DATABASE_URL is empty)
cd backend
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000

# Frontend (separate terminal)
cd frontend
npm install
cp .env.example .env
npm run dev
```

For production on **Supabase + Render**:
1. Run [supabase/migrations/001_twiggy_genie_schema.sql](supabase/migrations/001_twiggy_genie_schema.sql) in Supabase SQL Editor.
2. Deploy via [render.yaml](render.yaml) (unified Docker build using [backend/Dockerfile](backend/Dockerfile) in `frankfurt`).
3. Set `DATABASE_URL` (use Supabase **Session pooler**, port `5432`, IPv4), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET`, and optionally `GEMINI_API_KEY`.
