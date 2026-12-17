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


def _secret() -> str:
    """TOKEN_SECRET from the environment, else one kept in a git-ignored file so local players survive a restart."""
    if os.getenv("TOKEN_SECRET"):
        return os.environ["TOKEN_SECRET"]
    f = ROOT / "server" / ".token_secret"
    try:
        if f.exists():
            return f.read_text().strip()
        s = secrets.token_hex(32)
        f.write_text(s)
        f.chmod(0o600)
        return s
    except OSError:  # read-only disk
        return secrets.token_hex(32)


TOKEN_SECRET = _secret()
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]
STATIC_DIR = Path(os.getenv("STATIC_DIR", str(ROOT / "game" / "dist")))
WRITE_RATE_PER_MIN = int(os.getenv("WRITE_RATE_PER_MIN", "240"))
