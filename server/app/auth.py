"""Anonymous auth: a random bearer token per player; only an HMAC-SHA256 of it is stored."""
from __future__ import annotations

import hashlib
import hmac
import secrets
import string

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from .config import TOKEN_SECRET
from .db import get_db
from .models import Player

_ALPHABET = "".join(c for c in string.ascii_uppercase + string.digits if c not in "O0I1")


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hmac.new(TOKEN_SECRET.encode(), token.encode(), hashlib.sha256).hexdigest()


def new_share_code() -> str:
    return "".join(secrets.choice(_ALPHABET) for _ in range(8))


def current_player(authorization: str = Header(default=""), db: Session = Depends(get_db)) -> Player:
    if not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "missing token")
    token = authorization[7:].strip()
    # Token format: "<player_id>.<secret>" → O(1) lookup, constant-time compare.
    pid, _, _secret = token.partition(".")
    player = db.get(Player, pid) if pid else None
    if not player or not hmac.compare_digest(player.token_hash, hash_token(token)):
        raise HTTPException(401, "invalid token")
    return player
