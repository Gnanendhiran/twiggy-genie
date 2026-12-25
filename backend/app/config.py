"""Environment-based settings for Twiggy Genie (FastAPI + Supabase + MCP + LangGraph + Gemini)."""

from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent

load_dotenv(BACKEND_DIR / ".env")
load_dotenv(REPO_ROOT / ".env")


def _default_dataset_dir() -> Path:
    candidates = [
        BACKEND_DIR / "data" / "twiggy_genie_v1",
        REPO_ROOT / "1797832421911-twiggy_genie_v1" / "twiggy_genie_v1",
        REPO_ROOT / "data" / "twiggy_genie_v1",
    ]
    for c in candidates:
        if c.exists():
            return c
    return candidates[0]


DATASET_DIR = Path(os.getenv("TWIGGY_DATASET_DIR", str(_default_dataset_dir())))
DB_PATH = Path(os.getenv("TWIGGY_DB_PATH", str(BACKEND_DIR / "twiggy_genie.db")))

# Supabase PostgreSQL & Auth (when set, backend uses Supabase Postgres + Supabase Auth!)
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "").strip()
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
SUPABASE_JWT_SECRET = os.getenv("SUPABASE_JWT_SECRET", "").strip()

# Server
HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", "8000"))
CORS_ORIGINS = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "*").split(",")
    if o.strip()
]

# LLM (Gemini via LangGraph)
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip()

# Order lifecycle simulator
ENABLE_ORDER_SIMULATOR = os.getenv("ENABLE_ORDER_SIMULATOR", "true").lower() == "true"
ORDER_SIM_INTERVAL_SECONDS = float(os.getenv("ORDER_SIM_INTERVAL_SECONDS", "12"))

# Safety & confirmation rules
CONFIRMATION_TTL_SECONDS = int(os.getenv("CONFIRMATION_TTL_SECONDS", "300"))
HIGH_VALUE_THRESHOLD = 2000

# Demo reviewer credentials
DEMO_EMAIL = os.getenv("DEMO_EMAIL", "demo@twiggy.ai")
DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "TwiggyDemo123!")

# Cities & constants
CITY_CENTERS = {
    "Bengaluru": (12.9680, 77.5871),
    "Chennai": (13.0689, 80.2747),
    "Delhi": (28.6225, 77.2146),
    "Hyderabad": (17.3892, 78.4804),
    "Mumbai": (19.0590, 72.8782),
    "Pune": (18.5116, 73.8745),
}
DEFAULT_CITY = "Bengaluru"
SUPPORTED_CITIES = list(CITY_CENTERS.keys())
SUPPORTED_DIETS = ["veg", "jain", "eggetarian", "nonveg"]
SUPPORTED_ALLERGENS = [
    "peanut",
    "tree_nut",
    "dairy",
    "gluten",
    "soy",
    "egg",
    "shellfish",
]
ORDER_STAGES = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
]
CANCELLABLE_STAGES = {"PLACED", "ACCEPTED"}

# Pricing (INR)
PLATFORM_FEE = 5.0
GST_RATE = 0.05
MIN_DELIVERY_FEE = 15.0
MAX_DELIVERY_FEE = 49.0
DELIVERY_BASE_FEE = 12.0
DELIVERY_PER_KM_FEE = 3.0
AVG_SPEED_KM_PER_HOUR = 24.0

MCP_SERVER_NAME = "twiggy-genie-mcp"
MCP_SERVER_VERSION = "2.0.0"

# Pricing estimates for Gemini API cost reporting (USD / 1M tokens)
GEMINI_INPUT_COST_PER_1M = 0.10
GEMINI_OUTPUT_COST_PER_1M = 0.40
