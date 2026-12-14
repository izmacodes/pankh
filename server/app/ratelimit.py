"""Tiny in-memory sliding-window rate limiter for write endpoints (per client IP)."""
from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Deque, Dict

from fastapi import HTTPException, Request

from .config import WRITE_RATE_PER_MIN

_hits: Dict[str, Deque[float]] = defaultdict(deque)


def limit_writes(request: Request) -> None:
    ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "?")
    q = _hits[ip]
    now = time.monotonic()
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= WRITE_RATE_PER_MIN:
        raise HTTPException(429, "rate limited")
    q.append(now)


def reset() -> None:
    _hits.clear()
