from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..auth import current_player
from ..db import get_db
from ..models import GameSession, Player, now
from ..schemas import Board, BoardRow, Channel, LeaderRow

router = APIRouter(tags=["leaderboard"])
Period = Literal["today", "week", "all"]


def _since(period: str, tz_min: int) -> Optional[datetime]:
    """Start of the player's local day ("today") or of the last 7 local days ("week"), in UTC."""
    if period == "all":
        return None
    local = now() + timedelta(minutes=tz_min)
    day = local.replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=timezone.utc) - timedelta(minutes=tz_min)
    return day if period == "today" else day - timedelta(days=6)


def _best(level: int, channel: Optional[str], since: Optional[datetime]):
    """Each player's best finished flight. Endless Free Flight is never ranked."""
    q = (
        select(GameSession.player_id, GameSession.channel, func.max(GameSession.score).label("score"), func.max(GameSession.stars).label("stars"))
        .where(GameSession.level == level, GameSession.completed.is_(True), GameSession.mode != "free", or_(GameSession.ranked.is_(None), GameSession.ranked.is_(True)))
        .group_by(GameSession.player_id, GameSession.channel)
    )
    if channel:
        q = q.where(GameSession.channel == channel)
    if since:
        q = q.where(GameSession.ended_at >= since)
    return q.subquery()


@router.get("/leaderboard", response_model=List[LeaderRow])
def leaderboard(level: int = Query(ge=1, le=10), channel: Optional[Channel] = None, period: Period = "all", tz: int = Query(0, ge=-840, le=840), db: Session = Depends(get_db)):
    """Top 20 — best completed run per player, ranked only within the same input channel (fair comparison)."""
    sub = _best(level, channel, _since(period, tz))
    rows = db.execute(
        select(Player.handle, sub.c.score, sub.c.stars, sub.c.channel).join(sub, sub.c.player_id == Player.id).order_by(sub.c.score.desc(), Player.handle).limit(20)
    ).all()
    return [LeaderRow(handle=h, score=s, stars=st, channel=c) for h, s, st, c in rows]


@router.get("/leaderboard/board", response_model=Board)
def board(level: int = Query(ge=1, le=10), channel: Channel = Query(), period: Period = "all", tz: int = Query(0, ge=-840, le=840),
          authorization: str = Header(default=""), db: Session = Depends(get_db)):
    """Top 10 for one sky and channel, plus the caller's own rank even when it is outside the top 10."""
    me = current_player(authorization, db) if authorization else None
    sub = _best(level, channel, _since(period, tz))
    ranked = select(sub.c.player_id, sub.c.score, sub.c.stars, func.rank().over(order_by=sub.c.score.desc()).label("rank")).subquery()
    q = select(ranked.c.rank, Player.handle, ranked.c.score, ranked.c.stars, Player.id).join(ranked, ranked.c.player_id == Player.id)
    row = lambda r: BoardRow(rank=r[0], handle=r[1], score=r[2], stars=r[3], me=bool(me and r[4] == me.id))  # noqa: E731
    top = db.execute(q.order_by(ranked.c.rank, Player.handle).limit(10)).all()
    mine = db.execute(q.where(Player.id == me.id)).first() if me else None
    return Board(rows=[row(r) for r in top], you=row(mine) if mine else None, total=db.scalar(select(func.count()).select_from(sub)) or 0)
