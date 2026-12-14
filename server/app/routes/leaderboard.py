from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import GameSession, Player
from ..schemas import Channel, LeaderRow

router = APIRouter(tags=["leaderboard"])


@router.get("/leaderboard", response_model=List[LeaderRow])
def leaderboard(level: int = Query(ge=1, le=10), channel: Optional[Channel] = None, db: Session = Depends(get_db)):
    """Top 20 — best completed run per player, ranked only within the same input channel (fair comparison)."""
    best = (
        select(GameSession.player_id, GameSession.channel, func.max(GameSession.score).label("score"), func.max(GameSession.stars).label("stars"))
        .where(GameSession.level == level, GameSession.completed.is_(True))
        .group_by(GameSession.player_id, GameSession.channel)
    )
    if channel:
        best = best.where(GameSession.channel == channel)
    sub = best.subquery()
    rows = db.execute(
        select(Player.handle, sub.c.score, sub.c.stars, sub.c.channel).join(sub, sub.c.player_id == Player.id).order_by(sub.c.score.desc()).limit(20)
    ).all()
    return [LeaderRow(handle=h, score=s, stars=st, channel=c) for h, s, st, c in rows]
