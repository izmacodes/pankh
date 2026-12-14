"""PANKH API + static game host. One service = one link (FastAPI serves /api and the built game)."""
from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from .config import ALLOWED_ORIGINS, STATIC_DIR
from .db import Base, engine
from .routes import leaderboard, players, reports, sessions

log = logging.getLogger("pankh")
Base.metadata.create_all(engine)

app = FastAPI(title="PANKH API", version="1.0.0", docs_url="/api/docs", openapi_url="/api/openapi.json")
app.add_middleware(CORSMiddleware, allow_origins=ALLOWED_ORIGINS, allow_methods=["GET", "POST", "PUT", "PATCH"], allow_headers=["Authorization", "Content-Type"])


@app.middleware("http")
async def security_headers(request: Request, call_next):
    try:
        resp = await call_next(request)
    except Exception:  # never leak internals
        log.exception("unhandled error")
        resp = JSONResponse({"detail": "internal error"}, status_code=500)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "no-referrer")
    resp.headers.setdefault("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()")
    if request.url.path.startswith("/assets/") or request.url.path.startswith("/models/") or request.url.path.startswith("/mediapipe/"):
        resp.headers.setdefault("Cache-Control", "public, max-age=604800")
    return resp


@app.get("/api/health")
def health():
    try:
        with engine.connect() as c:
            c.execute(text("SELECT 1"))
        db = "ok"
    except Exception:
        db = "down"
    return {"status": "ok", "db": db}


for r in (players.router, sessions.router, leaderboard.router, reports.router):
    app.include_router(r, prefix="/api")

# ---- built game (Vite dist) with SPA fallback ----
if STATIC_DIR.exists():
    for sub in ("assets", "models", "mediapipe"):
        if (STATIC_DIR / sub).exists():
            app.mount(f"/{sub}", StaticFiles(directory=STATIC_DIR / sub), name=sub)

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = (STATIC_DIR / path).resolve()
        if path and f.is_file() and STATIC_DIR.resolve() in f.parents:
            return FileResponse(f)
        return FileResponse(STATIC_DIR / "index.html")
