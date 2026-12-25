"""Authentication layer: Supabase Auth JWT verification + hashed opaque MCP bearer tokens.

Supports both:
  1. **Supabase Auth JWTs** (verified via `SUPABASE_JWT_SECRET` or Supabase `/auth/v1/user`)
     when `SUPABASE_URL` is configured.
  2. **Hashed opaque Bearer tokens** (`twg_...`) stored in `auth_tokens` — used by
     `POST /api/eval/token`, external MCP clients, and local offline login/register.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import json
import secrets
import uuid
from typing import Any

import httpx
import jwt
from werkzeug.security import check_password_hash, generate_password_hash

from .config import (
    CITY_CENTERS,
    DEFAULT_CITY,
    SUPABASE_ANON_KEY,
    SUPABASE_JWT_SECRET,
    SUPABASE_URL,
)
from .database import get_conn, public_user, row_to_user, utc_iso, utc_now
from .safety import normalize_allergens, normalize_diet


class AuthError(Exception):
    def __init__(self, message: str, status_code: int = 401, code: str = "AUTH_ERROR"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


def supabase_auth_enabled() -> bool:
    return bool(SUPABASE_URL and (SUPABASE_ANON_KEY or SUPABASE_JWT_SECRET))


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def resolve_city_coords(
    city: str | None, lat: float | None = None, lng: float | None = None
) -> tuple[str, float, float]:
    normalized_city = DEFAULT_CITY
    if city:
        c_clean = str(city).strip().lower()
        for known in CITY_CENTERS:
            if known.lower() == c_clean:
                normalized_city = known
                break
        else:
            normalized_city = str(city).strip()
    default_lat, default_lng = CITY_CENTERS.get(normalized_city, CITY_CENTERS[DEFAULT_CITY])
    final_lat = float(lat) if lat is not None else default_lat
    final_lng = float(lng) if lng is not None else default_lng
    return normalized_city, final_lat, final_lng


TOKEN_TTL_DAYS = 45


def issue_token(user_id: str, label: str = "session", db_path=None) -> str:
    raw = f"twg_{secrets.token_urlsafe(32)}"
    now = utc_now()
    expires = now + timedelta(days=TOKEN_TTL_DAYS)
    with get_conn(db_path) as conn:
        conn.execute(
            "INSERT INTO auth_tokens (token_hash, user_id, label, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
            (hash_token(raw), user_id, label, utc_iso(now), utc_iso(expires)),
        )
    return raw


def revoke_token(raw_token: str | None, db_path=None) -> None:
    if not raw_token:
        return
    with get_conn(db_path) as conn:
        conn.execute("DELETE FROM auth_tokens WHERE token_hash = ?", (hash_token(raw_token),))


def _verify_supabase_jwt(token: str) -> dict[str, Any] | None:
    """Verify a Supabase Auth access token and return {sub, email, user_metadata}."""
    if not supabase_auth_enabled() or token.startswith("twg_"):
        return None
    if token.count(".") != 2:
        return None

    # Fast local HS256 verification when SUPABASE_JWT_SECRET is provided
    if SUPABASE_JWT_SECRET:
        try:
            claims = jwt.decode(
                token,
                SUPABASE_JWT_SECRET,
                algorithms=["HS256"],
                options={"verify_aud": False},
            )
            return {
                "sub": claims.get("sub"),
                "email": claims.get("email"),
                "user_metadata": claims.get("user_metadata") or {},
            }
        except jwt.PyJWTError:
            return None

    # Fallback remote verification via Supabase Auth API
    if SUPABASE_URL and SUPABASE_ANON_KEY:
        try:
            r = httpx.get(
                f"{SUPABASE_URL}/auth/v1/user",
                headers={
                    "Authorization": f"Bearer {token}",
                    "apikey": SUPABASE_ANON_KEY,
                },
                timeout=6.0,
            )
            if r.status_code == 200:
                data = r.json()
                return {
                    "sub": data.get("id"),
                    "email": data.get("email"),
                    "user_metadata": data.get("user_metadata") or {},
                }
        except httpx.HTTPError:
            return None
    return None


def _upsert_supabase_user(claims: dict[str, Any], db_path=None) -> dict[str, Any] | None:
    sub = claims.get("sub")
    email = (claims.get("email") or "").strip().lower()
    if not sub or not email:
        return None
    meta = claims.get("user_metadata") or {}
    with get_conn(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE auth_provider_id = ? OR email = ?",
            (sub, email),
        ).fetchone()
        if row:
            return row_to_user(row)
        uid = f"u_sb_{str(sub).replace('-', '')[:12]}"
        city, lat, lng = resolve_city_coords(meta.get("city", DEFAULT_CITY))
        try:
            diet = normalize_diet(meta.get("diet"), default="veg")
        except ValueError:
            diet = "veg"
        allergens = normalize_allergens(meta.get("allergens"))
        name = str(meta.get("name") or email.split("@")[0]).strip()
        address = str(meta.get("delivery_address") or f"Central {city}, India").strip()
        budget = float(meta["budget"]) if meta.get("budget") is not None else 500.0
        now = utc_iso()
        conn.execute(
            """
            INSERT INTO users
            (id, auth_provider_id, name, email, password_hash, delivery_address, city, lat, lng, diet, allergens_json, budget, is_eval, created_at, updated_at)
            VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                uid,
                sub,
                name,
                email,
                address,
                city,
                lat,
                lng,
                diet,
                json.dumps(allergens),
                budget,
                conn.bool_val(False),
                now,
                now,
            ),
        )
        created = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
    return row_to_user(created)


def get_user_by_token(raw_token: str | None, db_path=None) -> dict[str, Any] | None:
    if not raw_token:
        return None
    token = raw_token.strip()

    # 1. Check hashed opaque DB token first (covers /api/eval/token, MCP tokens, local auth)
    t_hash = hash_token(token)
    with get_conn(db_path) as conn:
        row = conn.execute(
            """
            SELECT u.*, t.expires_at AS token_expires_at
            FROM auth_tokens t
            JOIN users u ON u.id = t.user_id
            WHERE t.token_hash = ?
            """,
            (t_hash,),
        ).fetchone()
    if row:
        exp_raw = row["token_expires_at"]
        if exp_raw:
            try:
                exp_dt = datetime.fromisoformat(exp_raw)
                if exp_dt.tzinfo is None:
                    exp_dt = exp_dt.replace(tzinfo=timezone.utc)
                if utc_now() > exp_dt:
                    return None
            except ValueError:
                return None
        return row_to_user(row)

    # 2. Check Supabase Auth JWT if configured
    claims = _verify_supabase_jwt(token)
    if claims:
        return _upsert_supabase_user(claims, db_path=db_path)

    return None


def get_user_by_id(user_id: str, db_path=None) -> dict[str, Any] | None:
    with get_conn(db_path) as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return row_to_user(row)


def extract_bearer_token(auth_header: str | None) -> str | None:
    if not auth_header:
        return None
    if auth_header.lower().startswith("bearer "):
        tok = auth_header[7:].strip()
        return tok or None
    return None


def register_user(payload: dict[str, Any], db_path=None) -> dict[str, Any]:
    name = str(payload.get("name") or "").strip()
    email = str(payload.get("email") or "").strip().lower()
    password = str(payload.get("password") or "")
    if not name or not email or "@" not in email or len(password) < 6:
        raise AuthError("Valid name, email, and password (6+ chars) are required.", 400, "INVALID_INPUT")
    try:
        diet = normalize_diet(payload.get("diet"), default="veg")
    except ValueError as exc:
        raise AuthError(str(exc), 400, "INVALID_DIET") from exc
    allergens = normalize_allergens(payload.get("allergens"))
    city, lat, lng = resolve_city_coords(payload.get("city"), payload.get("lat"), payload.get("lng"))
    address = str(payload.get("delivery_address") or f"Central {city}, India").strip()
    budget = float(payload["budget"]) if payload.get("budget") not in (None, "") else None
    user_id = f"u_{uuid.uuid4().hex[:12]}"
    now = utc_iso()

    with get_conn(db_path) as conn:
        if conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
            raise AuthError("An account with this email already exists.", 409, "EMAIL_EXISTS")
        conn.execute(
            """
            INSERT INTO users
            (id, name, email, password_hash, delivery_address, city, lat, lng, diet, allergens_json, budget, is_eval, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                name,
                email,
                generate_password_hash(password),
                address,
                city,
                lat,
                lng,
                diet,
                json.dumps(allergens),
                budget,
                conn.bool_val(False),
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    user = row_to_user(row)
    assert user is not None
    token = issue_token(user_id, label="web_register", db_path=db_path)
    return {"token": token, "user": public_user(user)}


def login_user(payload: dict[str, Any], db_path=None) -> dict[str, Any]:
    email = str(payload.get("email") or "").strip().lower()
    password = str(payload.get("password") or "")
    with get_conn(db_path) as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    user = row_to_user(row)
    if not user or not user.get("password_hash") or not check_password_hash(user["password_hash"], password):
        raise AuthError("Invalid email or password.", 401, "INVALID_CREDENTIALS")
    token = issue_token(user["id"], label="web_login", db_path=db_path)
    return {"token": token, "user": public_user(user)}


def create_eval_user_and_token(payload: dict[str, Any], db_path=None) -> dict[str, Any]:
    """Mandatory competition contract: POST /api/eval/token."""
    try:
        diet = normalize_diet(payload.get("diet"), default="veg")
    except ValueError as exc:
        raise AuthError(str(exc), 400, "INVALID_DIET") from exc

    allergens = normalize_allergens(payload.get("allergens"))
    city, lat, lng = resolve_city_coords(payload.get("city"), payload.get("lat"), payload.get("lng"))
    budget = float(payload["budget"]) if payload.get("budget") not in (None, "") else None
    if budget is not None and budget < 0:
        raise AuthError("Budget cannot be negative.", 400, "INVALID_BUDGET")

    uid = f"u_eval_{uuid.uuid4().hex[:12]}"
    name = str(payload.get("name") or f"Eval User ({diet}, {city})").strip()
    address = str(
        payload.get("delivery_address") or payload.get("address") or f"100 MG Road, {city}"
    ).strip()
    email = f"{uid}@eval.twiggy.local"
    now = utc_iso()

    with get_conn(db_path) as conn:
        conn.execute(
            """
            INSERT INTO users
            (id, name, email, password_hash, delivery_address, city, lat, lng, diet, allergens_json, budget, is_eval, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                uid,
                name,
                email,
                generate_password_hash(secrets.token_urlsafe(24)),
                address,
                city,
                lat,
                lng,
                diet,
                json.dumps(allergens),
                budget,
                conn.bool_val(True),
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
    user = row_to_user(row)
    assert user is not None
    token = issue_token(uid, label="eval_token", db_path=db_path)
    return {"token": token, "user_id": uid, "profile": public_user(user)}


def update_user_profile(user_id: str, payload: dict[str, Any], db_path=None) -> dict[str, Any]:
    existing = get_user_by_id(user_id, db_path=db_path)
    if not existing:
        raise AuthError("User not found.", 404, "USER_NOT_FOUND")
    name = str(payload.get("name") or existing["name"]).strip()
    address = str(payload.get("delivery_address") or existing["delivery_address"]).strip()
    diet = existing["diet"]
    if payload.get("diet") is not None:
        try:
            diet = normalize_diet(payload["diet"])
        except ValueError as exc:
            raise AuthError(str(exc), 400, "INVALID_DIET") from exc
    allergens = existing["allergens"] if payload.get("allergens") is None else normalize_allergens(payload.get("allergens"))
    city, lat, lng = resolve_city_coords(
        payload.get("city") or existing["city"],
        payload.get("lat"),
        payload.get("lng"),
    )
    budget = existing["budget"]
    if "budget" in payload:
        budget = float(payload["budget"]) if payload["budget"] not in (None, "") else None
    now = utc_iso()
    with get_conn(db_path) as conn:
        conn.execute(
            """
            UPDATE users
            SET name = ?, delivery_address = ?, city = ?, lat = ?, lng = ?,
                diet = ?, allergens_json = ?, budget = ?, updated_at = ?
            WHERE id = ?
            """,
            (name, address, city, lat, lng, diet, json.dumps(allergens), budget, now, user_id),
        )
        # Invalidate pending confirmations whenever safety profile changes
        conn.execute(
            "DELETE FROM order_confirmations WHERE user_id = ? AND used = ?",
            (user_id, conn.bool_val(False)),
        )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    user = row_to_user(row)
    assert user is not None
    return public_user(user)
