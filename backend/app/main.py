"""Twiggy Genie — FastAPI Backend + Official MCP Server (/mcp) + LangGraph + Supabase."""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import agent, auth, commerce, mcp_server
from .config import (
    BACKEND_DIR,
    CORS_ORIGINS,
    DEMO_EMAIL,
    DEMO_PASSWORD,
    ENABLE_ORDER_SIMULATOR,
    GEMINI_API_KEY,
    GEMINI_MODEL,
    HIGH_VALUE_THRESHOLD,
    MCP_SERVER_NAME,
    MCP_SERVER_VERSION,
    ORDER_SIM_INTERVAL_SECONDS,
    ORDER_STAGES,
    REPO_ROOT,
    SUPABASE_URL,
    SUPPORTED_ALLERGENS,
    SUPPORTED_CITIES,
    SUPPORTED_DIETS,
)
from .database import backend_name, get_conn, init_db, public_user
from .schemas import (
    CancelOrderRequest,
    CartAddRequest,
    CartPatchRequest,
    ChatRequest,
    EvalTokenRequest,
    GroupCreateRequest,
    GroupItemRequest,
    LoginRequest,
    PlaceOrderRequest,
    PreviewOrderRequest,
    ProfileUpdateRequest,
    RegisterRequest,
)
from .seed import seed_database
from .simulator import OrderSimulator, advance_orders_once, event_bus

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("twiggy.fastapi")


def create_app(db_path: Any = None, start_simulator: bool = True) -> FastAPI:
    mcp_asgi = mcp_server.build_mcp_asgi_app(db_path_getter=lambda: app.state.db_path)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        init_db(db_path)
        stats = seed_database(db_path=db_path, force=False, seed_demo_user=True)
        logger.info("Database ready: %s", stats)

        sim: OrderSimulator | None = None
        if start_simulator and ENABLE_ORDER_SIMULATOR:
            sim = OrderSimulator(db_path=db_path, interval_seconds=ORDER_SIM_INTERVAL_SECONDS)
            sim.start()
            _app.state.simulator = sim

        # Start Official MCP Python SDK v2 session manager lifespan cleanly
        async with mcp_server.mcp.session_manager.run():
            yield

        if sim:
            sim.stop()

    app = FastAPI(
        title="Twiggy Genie API",
        description="AI-Powered Food Ordering over MCP (FastAPI + Supabase + Official MCP SDK v2 + LangGraph + Gemini)",
        version=MCP_SERVER_VERSION,
        lifespan=lifespan,
    )
    app.state.db_path = db_path

    app.add_middleware(
        CORSMiddleware,
        allow_origins=CORS_ORIGINS if "*" not in CORS_ORIGINS else ["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Mcp-Session-Id", "MCP-Protocol-Version"],
    )

    def _db():
        return app.state.db_path

    # ------------------------------------------------------------------
    # Exception Handlers
    # ------------------------------------------------------------------
    @app.exception_handler(commerce.CommerceError)
    async def handle_commerce(_req: Request, exc: commerce.CommerceError):
        return JSONResponse(status_code=exc.status_code, content=exc.to_dict())

    @app.exception_handler(auth.AuthError)
    async def handle_auth(_req: Request, exc: auth.AuthError):
        return JSONResponse(status_code=exc.status_code, content={"error": exc.message, "code": exc.code})

    # ------------------------------------------------------------------
    # Auth Dependency
    # ------------------------------------------------------------------
    def get_current_user(authorization: str | None = Header(default=None)) -> tuple[dict[str, Any], str]:
        token = auth.extract_bearer_token(authorization)
        user = auth.get_user_by_token(token, db_path=_db())
        if not user or not token:
            raise HTTPException(
                status_code=401,
                detail={"error": "Authentication required. Provide a valid Bearer token.", "code": "UNAUTHORIZED"},
                headers={"WWW-Authenticate": 'Bearer realm="twiggy-genie"'},
            )
        return user, token

    # ------------------------------------------------------------------
    # Health & Readiness Probes
    # ------------------------------------------------------------------
    @app.get("/healthz")
    def healthz():
        return {"status": "ok"}

    @app.get("/readyz")
    def readyz():
        try:
            with get_conn(_db()) as conn:
                r = conn.execute("SELECT COUNT(*) AS c FROM restaurants").fetchone()
                cnt = r["c"] if conn.postgres else r[0]
            return {"status": "ready", "database": backend_name(_db()), "restaurants": cnt}
        except Exception as exc:
            return JSONResponse(status_code=503, content={"status": "unavailable", "error": str(exc)})

    @app.get("/health")
    def health():
        return {
            "status": "ok",
            "service": "twiggy-genie",
            "stack": {
                "backend": "FastAPI",
                "database": backend_name(_db()),
                "auth": "supabase_auth + opaque_mcp_tokens" if auth.supabase_auth_enabled() else "opaque_mcp_tokens",
                "mcp": "official-mcp-python-sdk-v2 (Streamable HTTP)",
                "agent": f"LangGraph + Gemini ({GEMINI_MODEL})" if GEMINI_API_KEY else "LangGraph + Deterministic MCP NLU",
            },
            "mcp_endpoint": "/mcp",
            "mcp_server": MCP_SERVER_NAME,
            "version": MCP_SERVER_VERSION,
            "dataset": commerce.list_facets(db_path=_db()),
        }

    @app.get("/api/meta")
    def api_meta():
        facets = commerce.list_facets(db_path=_db())
        return {
            "cities": facets["cities"] or SUPPORTED_CITIES,
            "cuisines": facets["cuisines"],
            "diets": SUPPORTED_DIETS,
            "allergens": SUPPORTED_ALLERGENS,
            "order_stages": ORDER_STAGES,
            "high_value_threshold": HIGH_VALUE_THRESHOLD,
            "total_restaurants": facets["total_restaurants"],
            "open_restaurants": facets["open_restaurants"],
            "total_dishes": facets["total_dishes"],
            "demo_email": DEMO_EMAIL,
            "demo_password_hint": DEMO_PASSWORD,
            "supabase_configured": bool(SUPABASE_URL),
            "gemini_configured": bool(GEMINI_API_KEY),
            "database_backend": backend_name(_db()),
            "mcp_tools": mcp_server.list_tool_names(),
        }

    # ------------------------------------------------------------------
    # Mandatory Competition Evaluation Token Contract
    # ------------------------------------------------------------------
    @app.post("/api/eval/token")
    def eval_token(payload: EvalTokenRequest):
        return auth.create_eval_user_and_token(payload.model_dump(), db_path=_db())

    # ------------------------------------------------------------------
    # Auth & Profile Endpoints
    # ------------------------------------------------------------------
    @app.post("/api/auth/register", status_code=201)
    def api_register(payload: RegisterRequest):
        return auth.register_user(payload.model_dump(), db_path=_db())

    @app.post("/api/auth/login")
    def api_login(payload: LoginRequest):
        return auth.login_user(payload.model_dump(), db_path=_db())

    @app.post("/api/auth/logout")
    def api_logout(ctx=Depends(get_current_user)):
        _user, token = ctx
        auth.revoke_token(token, db_path=_db())
        return {"ok": True}

    @app.post("/api/auth/mcp-token")
    def api_create_mcp_token(ctx=Depends(get_current_user)):
        """Issue a dedicated long-lived Bearer token (`twg_...`) for Claude Desktop / Cursor / MCP Inspector."""
        user, _token = ctx
        new_tok = auth.issue_token(user["id"], label="mcp_client", db_path=_db())
        return {"token": new_tok, "user_id": user["id"], "label": "mcp_client"}

    @app.get("/api/auth/me")
    def api_me(ctx=Depends(get_current_user)):
        user, _token = ctx
        return {"user": public_user(user)}

    @app.put("/api/auth/profile")
    def api_update_profile(payload: ProfileUpdateRequest, ctx=Depends(get_current_user)):
        user, _token = ctx
        updated = auth.update_user_profile(user["id"], payload.model_dump(exclude_unset=True), db_path=_db())
        return {"user": updated}

    # ------------------------------------------------------------------
    # Commerce API (Restaurants, Menus, Cart, Orders, Suggestions, Groups)
    # ------------------------------------------------------------------
    @app.get("/api/suggestions")
    def api_suggestions(ctx=Depends(get_current_user)):
        user, _token = ctx
        return commerce.get_contextual_suggestions(user, db_path=_db())

    @app.get("/api/restaurants")
    def api_restaurants(
        query: str | None = None,
        city: str | None = None,
        cuisine: str | None = None,
        diet: str | None = None,
        max_price: float | None = None,
        max_eta_minutes: int | None = None,
        min_rating: float | None = None,
        min_spice_level: int | None = None,
        max_spice_level: int | None = None,
        exclude_allergens: str | None = None,
        jain_only: bool = False,
        open_only: bool = True,
        limit: int = Query(default=20, ge=1, le=50),
        ctx=Depends(get_current_user),
    ):
        user, _token = ctx
        extra_alg = [x.strip() for x in (exclude_allergens or "").split(",") if x.strip()] or None
        return commerce.search_restaurants(
            user,
            query=query,
            city=city,
            cuisine=cuisine,
            diet=diet,
            max_price=max_price,
            max_eta_minutes=max_eta_minutes,
            min_rating=min_rating,
            min_spice_level=min_spice_level,
            max_spice_level=max_spice_level,
            exclude_allergens=extra_alg,
            jain_only=jain_only,
            open_only=open_only,
            limit=limit,
            db_path=_db(),
        )

    @app.get("/api/restaurants/{restaurant_id}/menu")
    def api_menu(
        restaurant_id: str,
        include_unsafe: bool = True,
        max_price: float | None = None,
        query: str | None = None,
        ctx=Depends(get_current_user),
    ):
        user, _token = ctx
        return commerce.get_menu(
            user,
            restaurant_id,
            include_unsafe=include_unsafe,
            max_price=max_price,
            query=query,
            db_path=_db(),
        )

    @app.get("/api/cart")
    def api_get_cart(ctx=Depends(get_current_user)):
        user, _token = ctx
        return commerce.view_cart(user, db_path=_db())

    @app.post("/api/cart/items")
    def api_add_cart_item(payload: CartAddRequest, ctx=Depends(get_current_user)):
        user, _token = ctx
        return commerce.add_to_cart(
            user,
            dish_id=payload.dish_id,
            quantity=payload.quantity,
            replace_cart=payload.replace_cart,
            set_quantity=payload.set_quantity,
            db_path=_db(),
        )

    @app.patch("/api/cart/items/{dish_id}")
    def api_patch_cart_item(dish_id: str, payload: CartPatchRequest, ctx=Depends(get_current_user)):
        user, _token = ctx
        if payload.quantity <= 0:
            return commerce.remove_from_cart(user, dish_id, db_path=_db())
        return commerce.add_to_cart(user, dish_id, quantity=payload.quantity, set_quantity=True, db_path=_db())

    @app.delete("/api/cart/items/{dish_id}")
    def api_delete_cart_item(dish_id: str, ctx=Depends(get_current_user)):
        user, _token = ctx
        return commerce.remove_from_cart(user, dish_id, db_path=_db())

    @app.delete("/api/cart")
    def api_clear_cart(ctx=Depends(get_current_user)):
        user, _token = ctx
        return commerce.clear_cart(user, db_path=_db())

    @app.post("/api/orders/preview")
    def api_preview_order(payload: PreviewOrderRequest, ctx=Depends(get_current_user)):
        user, _token = ctx
        return commerce.preview_order(
            user, delivery_address=payload.delivery_address, notes=payload.notes, db_path=_db()
        )

    @app.post("/api/orders", status_code=201)
    def api_place_order(payload: PlaceOrderRequest, ctx=Depends(get_current_user)):
        user, _token = ctx
        return commerce.place_order(
            user,
            confirmation_id=payload.confirmation_id,
            confirm_above_2000=payload.confirm_above_2000,
            confirm_over_budget=payload.confirm_over_budget,
            db_path=_db(),
        )

    @app.get("/api/orders")
    def api_list_orders(ctx=Depends(get_current_user)):
        user, _token = ctx
        return {"orders": commerce.list_orders(user, db_path=_db())}

    @app.get("/api/orders/stream")
    async def api_orders_stream(token: str = Query(default=""), authorization: str | None = Header(default=None)):
        """Bonus G3: Real-time SSE push of order status transitions into Chat & Orders UI."""
        raw_tok = auth.extract_bearer_token(authorization) or token
        user = auth.get_user_by_token(raw_tok, db_path=_db())
        if not user:
            raise HTTPException(status_code=401, detail="Unauthorized")
        loop = asyncio.get_running_loop()
        q = event_bus.subscribe(user["id"], loop)

        async def gen() -> AsyncIterator[str]:
            try:
                yield f"event: connected\ndata: {json.dumps({'user_id': user['id']})}\n\n"
                while True:
                    try:
                        ev = await asyncio.wait_for(q.get(), timeout=20.0)
                        yield f"event: order_update\ndata: {json.dumps(ev, ensure_ascii=False)}\n\n"
                    except asyncio.TimeoutError:
                        yield ": keepalive\n\n"
            finally:
                event_bus.unsubscribe(user["id"], q)

        return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})

    @app.get("/api/orders/{order_id}")
    def api_get_order(order_id: str, ctx=Depends(get_current_user)):
        user, _token = ctx
        return commerce.track_order(user, order_id=order_id, db_path=_db())

    @app.post("/api/orders/{order_id}/cancel")
    def api_cancel_order(order_id: str, payload: CancelOrderRequest, ctx=Depends(get_current_user)):
        user, _token = ctx
        return commerce.cancel_order(user, order_id=order_id, reason=payload.reason, db_path=_db())

    @app.post("/api/orders/simulate-step")
    def api_simulate_step(ctx=Depends(get_current_user)):
        user, _token = ctx
        return {"advanced": advance_orders_once(db_path=_db(), min_age_seconds=0, user_id=user["id"])}

    @app.get("/api/favorites")
    def api_favorites(ctx=Depends(get_current_user)):
        user, _token = ctx
        return commerce.get_user_favorites(user, db_path=_db())

    # ------------------------------------------------------------------
    # Group Orders (shared links)
    # ------------------------------------------------------------------
    @app.post("/api/groups", status_code=201)
    def api_create_group(payload: GroupCreateRequest, ctx=Depends(get_current_user)):
        user, _token = ctx
        return commerce.create_group_order(user, title=payload.title, db_path=_db())

    @app.get("/api/groups/{share_code}")
    def api_get_group(share_code: str):
        return commerce.get_group_order(share_code, db_path=_db())

    @app.get("/api/groups/{share_code}/menu")
    def api_get_group_menu(share_code: str, query: str | None = None):
        return commerce.get_group_order_menu(share_code, query=query, db_path=_db())

    @app.post("/api/groups/{share_code}/items")
    def api_add_group_item(share_code: str, payload: GroupItemRequest):
        return commerce.add_item_to_group_order(
            share_code,
            guest_name=payload.guest_name,
            dish_id=payload.dish_id,
            quantity=payload.quantity,
            db_path=_db(),
        )

    @app.post("/api/groups/{share_code}/checkout")
    def api_checkout_group(share_code: str, ctx=Depends(get_current_user)):
        user, _token = ctx
        return commerce.import_group_order_to_cart(user, share_code, db_path=_db())

    # ------------------------------------------------------------------
    # Genie AI Chat (LangGraph + Gemini + Official MCP Tools)
    # ------------------------------------------------------------------
    @app.get("/api/chat/sessions")
    def api_chat_sessions(ctx=Depends(get_current_user)):
        user, _token = ctx
        return {"sessions": agent.list_sessions(user["id"], db_path=_db())}

    @app.get("/api/chat/sessions/{session_id}")
    def api_chat_session_detail(session_id: str, ctx=Depends(get_current_user)):
        user, _token = ctx
        sess = agent.ensure_session(user["id"], session_id=session_id, db_path=_db())
        msgs = agent.get_session_messages(user["id"], sess["id"], db_path=_db())
        return {"session": sess, "messages": msgs}

    @app.post("/api/chat")
    def api_chat(payload: ChatRequest, ctx=Depends(get_current_user)):
        user, token = ctx
        return agent.run_chat_turn(user, token, payload.message, session_id=payload.session_id, db_path=_db())

    @app.post("/api/chat/stream")
    async def api_chat_stream(payload: ChatRequest, ctx=Depends(get_current_user)):
        user, token = ctx
        dbp = _db()

        async def generate() -> AsyncIterator[str]:
            def sse(ev: str, data: Any) -> str:
                return f"event: {ev}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"

            yield sse("status", {"message": "Running LangGraph Genie agent via MCP tools..."})
            result = await asyncio.to_thread(
                agent.run_chat_turn, user, token, payload.message, session_id=payload.session_id, db_path=dbp
            )
            for step in result.get("tool_trace", []):
                yield sse("tool", step)
                await asyncio.sleep(0.025)
            words = result.get("reply", "").split(" ")
            for i in range(0, len(words), 5):
                piece = " ".join(words[i : i + 5]) + (" " if i + 5 < len(words) else "")
                yield sse("token", {"text": piece})
                await asyncio.sleep(0.015)
            yield sse("done", result)

        return StreamingResponse(
            generate(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    @app.get("/api/audit")
    def api_audit(ctx=Depends(get_current_user)):
        user, _token = ctx
        with get_conn(_db()) as conn:
            rows = conn.execute(
                """
                SELECT id, tool_name, arguments_json, is_error, error_code, latency_ms, created_at
                FROM mcp_audit_log WHERE user_id = ? ORDER BY id DESC LIMIT 40
                """,
                (user["id"],),
            ).fetchall()
        return {
            "logs": [
                {
                    "id": r["id"],
                    "tool_name": r["tool_name"],
                    "arguments": json.loads(r["arguments_json"] or "{}"),
                    "is_error": bool(r["is_error"]),
                    "error_code": r["error_code"],
                    "latency_ms": r["latency_ms"],
                    "created_at": r["created_at"],
                }
                for r in rows
            ]
        }

    # Mount Official MCP Python SDK v2 Streamable HTTP Server at /mcp
    app.mount("/mcp", mcp_asgi)

    # Rewrite exact `/mcp` -> `/mcp/` so POST clients without trailing slash
    # never hit a 307 redirect, and attach standard security headers.
    @app.middleware("http")
    async def normalize_mcp_and_security_headers(request: Request, call_next):
        if request.scope.get("path") == "/mcp":
            request.scope["path"] = "/mcp/"
        req_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
        response = await call_next(request)
        response.headers.setdefault("X-Request-Id", req_id)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

    # Optional unified SPA serving when frontend build (dist/) is present alongside backend
    dist_dir = next(
        (p for p in (BACKEND_DIR / "static", REPO_ROOT / "frontend" / "dist") if (p / "index.html").exists()),
        None,
    )
    if dist_dir:
        assets_dir = dist_dir / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}")
        def serve_spa(full_path: str):
            if full_path.startswith(("api/", "mcp", "health", "docs", "openapi.json", "redoc")):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = dist_dir / full_path
            if full_path and candidate.is_file():
                return FileResponse(str(candidate))
            return FileResponse(
                str(dist_dir / "index.html"),
                headers={"Cache-Control": "no-store, no-cache, must-revalidate, max-age=0"},
            )

    return app


app = create_app(start_simulator=True)
