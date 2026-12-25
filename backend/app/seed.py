"""Reproducible dataset seeder for Supabase PostgreSQL and local SQLite."""

from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any

from werkzeug.security import generate_password_hash

from .config import CITY_CENTERS, DATASET_DIR, DEMO_EMAIL, DEMO_PASSWORD
from .database import backend_name, get_conn, init_db, utc_iso
from .safety import normalize_allergens


def _load_restaurants(dataset_dir: Path) -> list[dict[str, Any]]:
    json_path = dataset_dir / "restaurants.json"
    csv_path = dataset_dir / "restaurants.csv"
    if json_path.exists():
        with json_path.open("r", encoding="utf-8") as f:
            return json.load(f)
    rows = []
    with csv_path.open("r", encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            rows.append(
                {
                    "id": row["id"],
                    "name": row["name"],
                    "city": row["city"],
                    "cuisine": row["cuisine"],
                    "description": row["description"],
                    "lat": float(row["lat"]),
                    "lng": float(row["lng"]),
                    "rating": float(row["rating"]),
                    "open_hours": row["open_hours"],
                    "is_open": str(row["is_open"]).strip().lower() in ("true", "1", "yes"),
                    "price_band": int(row["price_band"]),
                }
            )
    return rows


def _load_dishes(dataset_dir: Path) -> list[dict[str, Any]]:
    json_path = dataset_dir / "dishes.json"
    csv_path = dataset_dir / "dishes.csv"
    if json_path.exists():
        with json_path.open("r", encoding="utf-8") as f:
            return json.load(f)
    rows = []
    with csv_path.open("r", encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            rows.append(
                {
                    "id": row["id"],
                    "restaurant_id": row["restaurant_id"],
                    "name": row["name"],
                    "veg_type": row["veg_type"],
                    "jain_friendly": str(row["jain_friendly"]).strip().lower() in ("true", "1", "yes"),
                    "spice_level": int(row["spice_level"]),
                    "allergens": [a.strip() for a in (row.get("allergens") or "").split(";") if a.strip()],
                    "price": float(row["price"]),
                    "prep_minutes": int(row["prep_minutes"]),
                    "rating": float(row["rating"]),
                }
            )
    return rows


def seed_database(
    db_path: Path | str | None = None,
    dataset_dir: Path | str | None = None,
    force: bool = False,
    seed_demo_user: bool = True,
) -> dict[str, Any]:
    init_db(db_path)
    ds_dir = Path(dataset_dir) if dataset_dir else DATASET_DIR

    with get_conn(db_path) as conn:
        r_row = conn.execute("SELECT COUNT(*) AS c FROM restaurants").fetchone()
        d_row = conn.execute("SELECT COUNT(*) AS c FROM dishes").fetchone()
        existing_r = r_row["c"] if conn.postgres else r_row[0]
        existing_d = d_row["c"] if conn.postgres else d_row[0]

        if not force and existing_r >= 120 and existing_d >= 3000:
            if seed_demo_user:
                _ensure_demo_user(conn)
            return {
                "backend": backend_name(db_path),
                "restaurants": existing_r,
                "dishes": existing_d,
                "seeded": False,
            }

        restaurants = _load_restaurants(ds_dir)
        dishes = _load_dishes(ds_dir)

        rest_sql = (
            """
            INSERT INTO restaurants
            (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET
              name=EXCLUDED.name, city=EXCLUDED.city, cuisine=EXCLUDED.cuisine,
              description=EXCLUDED.description, lat=EXCLUDED.lat, lng=EXCLUDED.lng,
              rating=EXCLUDED.rating, open_hours=EXCLUDED.open_hours,
              is_open=EXCLUDED.is_open, price_band=EXCLUDED.price_band
            """
            if conn.postgres
            else """
            INSERT OR REPLACE INTO restaurants
            (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """
        )

        dish_sql = (
            """
            INSERT INTO dishes
            (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens_json, price, prep_minutes, rating)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET
              restaurant_id=EXCLUDED.restaurant_id, name=EXCLUDED.name,
              veg_type=EXCLUDED.veg_type, jain_friendly=EXCLUDED.jain_friendly,
              spice_level=EXCLUDED.spice_level, allergens_json=EXCLUDED.allergens_json,
              price=EXCLUDED.price, prep_minutes=EXCLUDED.prep_minutes, rating=EXCLUDED.rating
            """
            if conn.postgres
            else """
            INSERT OR REPLACE INTO dishes
            (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens_json, price, prep_minutes, rating)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """
        )

        conn.executemany(
            rest_sql,
            [
                (
                    r["id"],
                    r["name"],
                    r["city"],
                    r["cuisine"],
                    r.get("description", ""),
                    float(r["lat"]),
                    float(r["lng"]),
                    float(r["rating"]),
                    r.get("open_hours", "10:00-23:00"),
                    conn.bool_val(bool(r.get("is_open", True))),
                    int(r.get("price_band", 2)),
                )
                for r in restaurants
            ],
        )

        conn.executemany(
            dish_sql,
            [
                (
                    d["id"],
                    d["restaurant_id"],
                    d["name"],
                    str(d["veg_type"]).strip().lower(),
                    conn.bool_val(bool(d.get("jain_friendly"))),
                    int(d.get("spice_level", 0)),
                    json.dumps(normalize_allergens(d.get("allergens", []))),
                    float(d["price"]),
                    int(d.get("prep_minutes", 15)),
                    float(d.get("rating", 4.0)),
                )
                for d in dishes
            ],
        )

        now = utc_iso()
        if conn.postgres:
            conn.execute(
                "INSERT INTO schema_meta (key, value) VALUES ('seeded_at', ?) "
                "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
                (now,),
            )
        else:
            conn.execute(
                "INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('seeded_at', ?)",
                (now,),
            )

        if seed_demo_user:
            _ensure_demo_user(conn)

        return {
            "backend": backend_name(db_path),
            "restaurants": len(restaurants),
            "dishes": len(dishes),
            "seeded": True,
        }


def _ensure_demo_user(conn) -> None:
    row = conn.execute("SELECT id FROM users WHERE email = ?", (DEMO_EMAIL,)).fetchone()
    if row:
        return
    now = utc_iso()
    lat, lng = CITY_CENTERS["Bengaluru"]
    conn.execute(
        """
        INSERT INTO users
        (id, name, email, password_hash, delivery_address, city, lat, lng, diet, allergens_json, budget, is_eval, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "u_demo_genie",
            "Aarav Sharma",
            DEMO_EMAIL,
            generate_password_hash(DEMO_PASSWORD),
            "42 Indiranagar 100 Feet Road, Bengaluru 560038",
            "Bengaluru",
            lat,
            lng,
            "veg",
            json.dumps(["peanut"]),
            600.0,
            conn.bool_val(False),
            now,
            now,
        ),
    )


if __name__ == "__main__":
    print(seed_database(force=True))
