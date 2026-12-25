"""Dual-mode database adapter: Supabase PostgreSQL (DATABASE_URL) or local SQLite.

When `DATABASE_URL` is configured (Supabase / Neon / Render Postgres), every query runs
against PostgreSQL via `psycopg` using the schema in `supabase/migrations/001_twiggy_genie_schema.sql`.
When unset (local offline tests/CI), it transparently uses SQLite WAL with the exact same interface.
"""

from __future__ import annotations

import json
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator, Sequence

from .config import DATABASE_URL, DB_PATH, REPO_ROOT

_init_lock = threading.Lock()
_initialized_keys: set[str] = set()

SQLITE_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    auth_provider_id TEXT UNIQUE,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL DEFAULT '',
    delivery_address TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT 'Bengaluru',
    lat REAL NOT NULL DEFAULT 12.9680,
    lng REAL NOT NULL DEFAULT 77.5871,
    diet TEXT NOT NULL DEFAULT 'veg' CHECK (diet IN ('veg', 'jain', 'eggetarian', 'nonveg')),
    allergens_json TEXT NOT NULL DEFAULT '[]',
    budget REAL,
    is_eval INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT 'session',
    created_at TEXT NOT NULL,
    expires_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens(user_id);

CREATE TABLE IF NOT EXISTS restaurants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    cuisine TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    rating REAL NOT NULL,
    open_hours TEXT NOT NULL,
    is_open INTEGER NOT NULL DEFAULT 1,
    price_band INTEGER NOT NULL DEFAULT 2
);
CREATE INDEX IF NOT EXISTS idx_restaurants_city ON restaurants(city);
CREATE INDEX IF NOT EXISTS idx_restaurants_cuisine ON restaurants(cuisine);
CREATE INDEX IF NOT EXISTS idx_restaurants_open ON restaurants(is_open);

CREATE TABLE IF NOT EXISTS dishes (
    id TEXT PRIMARY KEY,
    restaurant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    veg_type TEXT NOT NULL CHECK (veg_type IN ('veg', 'egg', 'nonveg')),
    jain_friendly INTEGER NOT NULL DEFAULT 0,
    spice_level INTEGER NOT NULL DEFAULT 0,
    allergens_json TEXT NOT NULL DEFAULT '[]',
    price REAL NOT NULL,
    prep_minutes INTEGER NOT NULL,
    rating REAL NOT NULL,
    FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_dishes_restaurant ON dishes(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_dishes_veg_type ON dishes(veg_type);
CREATE INDEX IF NOT EXISTS idx_dishes_jain ON dishes(jain_friendly);
CREATE INDEX IF NOT EXISTS idx_dishes_price ON dishes(price);

CREATE TABLE IF NOT EXISTS cart_items (
    user_id TEXT NOT NULL,
    dish_id TEXT NOT NULL,
    restaurant_id TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    added_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, dish_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (dish_id) REFERENCES dishes(id) ON DELETE CASCADE,
    FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_cart_user ON cart_items(user_id);

CREATE TABLE IF NOT EXISTS order_confirmations (
    confirmation_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    cart_hash TEXT NOT NULL,
    restaurant_id TEXT NOT NULL,
    delivery_address TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    subtotal REAL NOT NULL,
    delivery_fee REAL NOT NULL,
    platform_fee REAL NOT NULL,
    taxes_gst REAL NOT NULL,
    total REAL NOT NULL,
    eta_minutes INTEGER NOT NULL,
    requires_extra_confirmation INTEGER NOT NULL DEFAULT 0,
    exceeds_user_budget INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    used_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_confirmations_user ON order_confirmations(user_id);

CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    restaurant_id TEXT NOT NULL,
    restaurant_name TEXT NOT NULL,
    confirmation_id TEXT NOT NULL,
    delivery_address TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK (status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
    subtotal REAL NOT NULL,
    delivery_fee REAL NOT NULL,
    platform_fee REAL NOT NULL,
    taxes_gst REAL NOT NULL,
    total REAL NOT NULL,
    eta_minutes INTEGER NOT NULL,
    distance_km REAL NOT NULL DEFAULT 0,
    timeline_json TEXT NOT NULL,
    cancel_reason TEXT,
    refund_amount REAL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_confirmation_unique ON orders(confirmation_id);

CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    dish_id TEXT NOT NULL,
    dish_name TEXT NOT NULL,
    veg_type TEXT NOT NULL,
    jain_friendly INTEGER NOT NULL DEFAULT 0,
    spice_level INTEGER NOT NULL DEFAULT 0,
    allergens_json TEXT NOT NULL DEFAULT '[]',
    unit_price REAL NOT NULL,
    quantity INTEGER NOT NULL,
    line_total REAL NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

CREATE TABLE IF NOT EXISTS chat_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT 'New Genie Chat',
    context_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user ON chat_sessions(user_id);

CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(session_id);

CREATE TABLE IF NOT EXISTS mcp_audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    tool_name TEXT NOT NULL,
    arguments_json TEXT NOT NULL,
    is_error INTEGER NOT NULL DEFAULT 0,
    error_code TEXT,
    latency_ms REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS group_orders (
    share_code TEXT PRIMARY KEY,
    host_user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    restaurant_id TEXT,
    items_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'OPEN',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (host_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS schema_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"""


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def utc_iso(dt: datetime | None = None) -> str:
    return (dt or utc_now()).isoformat()


def is_postgres(db_path: Path | str | None = None) -> bool:
    # Explicit db_path (e.g. unit test temp sqlite file) always uses SQLite
    if db_path is not None:
        return False
    return bool(DATABASE_URL and DATABASE_URL.startswith(("postgres://", "postgresql://")))


def backend_name(db_path: Path | str | None = None) -> str:
    return "supabase_postgresql" if is_postgres(db_path) else "sqlite_local"


class _UnifiedCursor:
    def __init__(self, cur, postgres: bool):
        self._cur = cur
        self._pg = postgres

    @property
    def rowcount(self) -> int:
        return self._cur.rowcount

    def fetchone(self):
        return self._cur.fetchone()

    def fetchall(self):
        return self._cur.fetchall()


class DBConn:
    """Thin DB wrapper unifying SQLite and Supabase PostgreSQL (psycopg)."""

    def __init__(self, raw_conn, postgres: bool):
        self._conn = raw_conn
        self.postgres = postgres

    def _adapt_sql(self, sql: str) -> str:
        if not self.postgres:
            return sql
        # Convert SQLite `?` placeholders and `INSERT OR REPLACE` idioms for PostgreSQL
        s = sql.replace("?", "%s")
        if "INSERT OR IGNORE" in s:
            s = s.replace("INSERT OR IGNORE", "INSERT") + " ON CONFLICT DO NOTHING"
        return s

    def execute(self, sql: str, params: Sequence[Any] = ()) -> _UnifiedCursor:
        adapted = self._adapt_sql(sql)
        cur = self._conn.execute(adapted, tuple(params))
        return _UnifiedCursor(cur, self.postgres)

    def executemany(self, sql: str, seq_of_params: Sequence[Sequence[Any]]) -> None:
        adapted = self._adapt_sql(sql)
        if self.postgres:
            with self._conn.cursor() as cur:
                cur.executemany(adapted, seq_of_params)
        else:
            self._conn.executemany(adapted, seq_of_params)

    def bool_val(self, v: bool) -> Any:
        return bool(v) if self.postgres else (1 if v else 0)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()


def init_db(db_path: Path | str | None = None) -> str:
    pg = is_postgres(db_path)
    key = "pg:" + DATABASE_URL[:32] if pg else "sqlite:" + str(Path(db_path or DB_PATH).resolve())

    with _init_lock:
        if pg:
            import psycopg  # type: ignore

            bundled_sql = Path(__file__).resolve().parent / "schema_pg.sql"
            sql_file = bundled_sql if bundled_sql.exists() else (REPO_ROOT / "supabase" / "migrations" / "001_twiggy_genie_schema.sql")
            schema_sql = sql_file.read_text(encoding="utf-8")
            with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
                conn.execute(schema_sql)
                conn.execute(
                    "INSERT INTO public.schema_meta (key, value) VALUES ('schema_version', '2') "
                    "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value"
                )
        else:
            path = Path(db_path) if db_path else Path(DB_PATH)
            path.parent.mkdir(parents=True, exist_ok=True)
            conn = sqlite3.connect(str(path), timeout=30, check_same_thread=False)
            try:
                conn.execute("PRAGMA journal_mode=WAL;")
                conn.execute("PRAGMA foreign_keys=ON;")
                conn.execute("PRAGMA busy_timeout=15000;")
                conn.executescript(SQLITE_SCHEMA_SQL)
                conn.execute(
                    "INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('schema_version', '2')"
                )
                conn.commit()
            finally:
                conn.close()
        _initialized_keys.add(key)
    return backend_name(db_path)


@contextmanager
def get_conn(db_path: Path | str | None = None) -> Iterator[DBConn]:
    pg = is_postgres(db_path)
    key = "pg:" + DATABASE_URL[:32] if pg else "sqlite:" + str(Path(db_path or DB_PATH).resolve())
    if key not in _initialized_keys:
        init_db(db_path)

    if pg:
        import psycopg  # type: ignore
        from psycopg.rows import dict_row  # type: ignore

        raw = psycopg.connect(DATABASE_URL, row_factory=dict_row)
        wrapped = DBConn(raw, postgres=True)
    else:
        path = Path(db_path) if db_path else Path(DB_PATH)
        raw = sqlite3.connect(str(path), timeout=30, check_same_thread=False)
        raw.row_factory = sqlite3.Row
        raw.execute("PRAGMA foreign_keys=ON;")
        raw.execute("PRAGMA busy_timeout=15000;")
        wrapped = DBConn(raw, postgres=False)

    try:
        yield wrapped
        wrapped.commit()
    except Exception:
        wrapped.rollback()
        raise
    finally:
        wrapped.close()


def row_to_user(row) -> dict[str, Any] | None:
    if row is None:
        return None
    d = dict(row)
    d["allergens"] = json.loads(d.pop("allergens_json", "[]") or "[]")
    d["is_eval"] = bool(d.get("is_eval"))
    return d


def public_user(user: dict[str, Any]) -> dict[str, Any]:
    from .safety import find_unknown_allergens

    allergens = user.get("allergens", [])
    return {
        "id": user["id"],
        "name": user["name"],
        "email": user["email"],
        "delivery_address": user["delivery_address"],
        "city": user["city"],
        "lat": user["lat"],
        "lng": user["lng"],
        "diet": user["diet"],
        "allergens": allergens,
        "unknown_allergens": find_unknown_allergens(allergens),
        "budget": user.get("budget"),
        "created_at": user["created_at"],
        "updated_at": user["updated_at"],
    }


def row_to_restaurant(row) -> dict[str, Any]:
    d = dict(row)
    d["is_open"] = bool(d["is_open"])
    return d


def row_to_dish(row) -> dict[str, Any]:
    d = dict(row)
    d["jain_friendly"] = bool(d["jain_friendly"])
    d["allergens"] = json.loads(d.pop("allergens_json", "[]") or "[]")
    return d
