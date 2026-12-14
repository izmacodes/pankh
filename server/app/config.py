"""Configuration from environment variables (.env supported). Secrets never live in the repo."""
from __future__ import annotations

import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")


def _db_url() -> str:
    url = os.getenv("DATABASE_URL", f"sqlite:///{ROOT / 'server' / 'pankh.db'}")
    # Neon/Render give postgres:// or postgresql:// — use the psycopg 3 driver.
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


DATABASE_URL = _db_url()
TOKEN_SECRET = os.getenv("TOKEN_SECRET") or secrets.token_hex(32)  # random per boot if unset (dev only)
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]
STATIC_DIR = Path(os.getenv("STATIC_DIR", str(ROOT / "game" / "dist")))
WRITE_RATE_PER_MIN = int(os.getenv("WRITE_RATE_PER_MIN", "240"))
