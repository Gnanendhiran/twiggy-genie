"""Order lifecycle simulator with live SSE event broadcasting per user (Bonus G3)."""

from __future__ import annotations

import asyncio
import json
import logging
import threading
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any

from .config import ORDER_SIM_INTERVAL_SECONDS, ORDER_STAGES
from .database import get_conn, utc_iso, utc_now

logger = logging.getLogger("twiggy.simulator")

STAGE_MESSAGES = {
    "PLACED": "Order placed and sent to the restaurant.",
    "ACCEPTED": "Restaurant accepted your order and confirmed availability.",
    "PREPARING": "Chef is preparing your fresh dishes.",
    "OUT_FOR_DELIVERY": "Delivery partner picked up your order and is on the way.",
    "DELIVERED": "Order delivered! Enjoy your meal.",
}


class OrderEventBus:
    """Thread-safe per-user pub/sub hub pushing live order updates into SSE streams."""

    def __init__(self):
        self._lock = threading.Lock()
        self._subscribers: dict[str, list[tuple[asyncio.AbstractEventLoop, asyncio.Queue]]] = defaultdict(list)

    def subscribe(self, user_id: str, loop: asyncio.AbstractEventLoop) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=50)
        with self._lock:
            self._subscribers[user_id].append((loop, q))
        return q

    def unsubscribe(self, user_id: str, q: asyncio.Queue) -> None:
        with self._lock:
            subs = self._subscribers.get(user_id, [])
            self._subscribers[user_id] = [(lp, mq) for lp, mq in subs if mq is not q]
            if not self._subscribers[user_id]:
                self._subscribers.pop(user_id, None)

    def publish(self, user_id: str, event: dict[str, Any]) -> None:
        with self._lock:
            subs = list(self._subscribers.get(user_id, []))
        for loop, q in subs:
            try:
                loop.call_soon_threadsafe(_safe_put, q, event)
            except RuntimeError:
                pass


def _safe_put(q: asyncio.Queue, item: dict[str, Any]) -> None:
    try:
        q.put_nowait(item)
    except asyncio.QueueFull:
        pass


event_bus = OrderEventBus()


def advance_orders_once(
    db_path=None, min_age_seconds: float | None = None, user_id: str | None = None
) -> list[dict[str, Any]]:
    threshold = ORDER_SIM_INTERVAL_SECONDS if min_age_seconds is None else float(min_age_seconds)
    now = utc_now()
    now_str = utc_iso(now)
    advanced: list[dict[str, Any]] = []

    with get_conn(db_path) as conn:
        if user_id:
            rows = conn.execute(
                """
                SELECT id, user_id, restaurant_name, status, timeline_json, updated_at
                FROM orders
                WHERE user_id = ? AND status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')
                """,
                (user_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT id, user_id, restaurant_name, status, timeline_json, updated_at
                FROM orders
                WHERE status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')
                """
            ).fetchall()

        for row in rows:
            try:
                updated_dt = datetime.fromisoformat(row["updated_at"])
                if updated_dt.tzinfo is None:
                    updated_dt = updated_dt.replace(tzinfo=timezone.utc)
            except ValueError:
                updated_dt = now
            if (now - updated_dt).total_seconds() < threshold:
                continue

            cur_status = row["status"]
            idx = ORDER_STAGES.index(cur_status) if cur_status in ORDER_STAGES else -1
            if idx < 0 or idx >= len(ORDER_STAGES) - 1:
                continue

            next_status = ORDER_STAGES[idx + 1]
            message = STAGE_MESSAGES.get(next_status, next_status)
            timeline = json.loads(row["timeline_json"] or "[]")
            timeline.append({"status": next_status, "message": message, "timestamp": now_str})
            cur = conn.execute(
                """
                UPDATE orders
                SET status = ?, timeline_json = ?, updated_at = ?
                WHERE id = ? AND status = ?
                """,
                (next_status, json.dumps(timeline), now_str, row["id"], cur_status),
            )
            if cur.rowcount == 1:
                ev = {
                    "order_id": row["id"],
                    "user_id": row["user_id"],
                    "restaurant_name": row["restaurant_name"],
                    "from": cur_status,
                    "to": next_status,
                    "message": message,
                    "timestamp": now_str,
                }
                advanced.append(ev)
                event_bus.publish(row["user_id"], ev)

    return advanced


class OrderSimulator:
    def __init__(self, db_path=None, interval_seconds: float | None = None):
        self.db_path = db_path
        self.interval_seconds = (
            float(interval_seconds) if interval_seconds is not None else ORDER_SIM_INTERVAL_SECONDS
        )
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(
            target=self._run, name="twiggy-order-simulator", daemon=True
        )
        self._thread.start()
        logger.info("Order simulator started (step interval %.1fs)", self.interval_seconds)

    def stop(self) -> None:
        self._stop.set()

    def _run(self) -> None:
        poll = max(1.0, min(3.0, self.interval_seconds / 4.0))
        while not self._stop.is_set():
            try:
                for ev in advance_orders_once(self.db_path, self.interval_seconds):
                    logger.info("Order %s: %s -> %s", ev["order_id"], ev["from"], ev["to"])
            except Exception:
                logger.exception("Simulator tick failed")
            self._stop.wait(poll)
