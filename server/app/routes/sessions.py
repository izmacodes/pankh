from __future__ import annotations

from datetime import timedelta, timezone
from typing import List

from fastapi import APIRouter, Body, Depends, HTTPException, Response
from pydantic import Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from typing_extensions import Annotated

from ..auth import current_player
from ..db import get_db
from ..models import GameSession, Player, SessionMetric, now
from ..ratelimit import limit_writes
from ..rules import problem
from ..schemas import MetricIn, SessionCreate, SessionCreated, SessionEnd, SessionOut, SessionSync

router = APIRouter(tags=["sessions"])


def _owned(sid: str, me: Player, db: Session) -> GameSession:
    s = db.get(GameSession, sid)
    if not s:
        raise HTTPException(404, "session not found")
    if s.player_id != me.id:
        raise HTTPException(403, "not your session")
    return s


@router.post("/sessions", response_model=SessionCreated, status_code=201, dependencies=[Depends(limit_writes)])
def start_session(body: SessionCreate, me: Player = Depends(current_player), db: Session = Depends(get_db)):
    s = GameSession(player_id=me.id, **body.model_dump())
    db.add(s)
    db.commit()
    return SessionCreated(id=s.id)


@router.post("/sessions/{sid}/metrics", status_code=204, dependencies=[Depends(limit_writes)])
def add_metrics(sid: str, rows: Annotated[List[MetricIn], Body(max_length=200)], me: Player = Depends(current_player), db: Session = Depends(get_db)):
    _owned(sid, me, db)
    db.add_all(SessionMetric(session_id=sid, **r.model_dump()) for r in rows)
    db.commit()
    return Response(status_code=204)


@router.patch("/sessions/{sid}", response_model=SessionOut, dependencies=[Depends(limit_writes)])
def end_session(sid: str, body: SessionEnd, me: Player = Depends(current_player), db: Session = Depends(get_db)):
    s = _owned(sid, me, db)
    for k, v in body.model_dump().items():
        setattr(s, k, v)
    s.ended_at = now()
    start = s.started_at if s.started_at.tzinfo else s.started_at.replace(tzinfo=timezone.utc)
    s.duration_ms = int((s.ended_at - start).total_seconds() * 1000)
    # Kept for the player's own report, but an impossible result never reaches a leaderboard.
    s.ranked = problem(s.level, s.mode, s.score, s.stars, s.completed, s.duration_ms) is None
    db.commit()
    return SessionOut.model_validate(s)


MAX_FLIGHTS_PER_10_MIN = 60


@router.post("/sessions/sync", response_model=SessionOut, dependencies=[Depends(limit_writes)])
def sync_session(body: SessionSync, me: Player = Depends(current_player), db: Session = Depends(get_db)):
    """Store one finished flight. Sending it again (after a lost reply) returns the stored one."""
    def stored():
        return db.execute(select(GameSession).where(GameSession.player_id == me.id, GameSession.client_id == body.client_id)).scalar_one_or_none()

    if s := stored():
        return SessionOut.model_validate(s)
    why = problem(body.level, body.mode, body.score, body.stars, body.completed, body.duration_ms)
    if why:
        raise HTTPException(422, why)
    t = now()
    recent = db.scalar(select(func.count()).select_from(GameSession).where(GameSession.player_id == me.id, GameSession.ended_at > t - timedelta(minutes=10), GameSession.ended_at <= t))
    if (recent or 0) >= MAX_FLIGHTS_PER_10_MIN:
        raise HTTPException(429, "too many flights")
    start = body.started_at if body.started_at.tzinfo else body.started_at.replace(tzinfo=timezone.utc)
    start = min(max(start, t - timedelta(days=365)), t)         # a wrong device clock cannot post into the future
    s = GameSession(player_id=me.id, started_at=start, ended_at=min(start + timedelta(milliseconds=body.duration_ms), t), ranked=True,
                    **body.model_dump(exclude={"metrics", "started_at"}))
    s.metrics = [SessionMetric(**m.model_dump()) for m in body.metrics]
    db.add(s)
    try:
        db.commit()
    except IntegrityError:                                     # two tabs synced the same flight at once
        db.rollback()
        return SessionOut.model_validate(stored())
    return SessionOut.model_validate(s)
