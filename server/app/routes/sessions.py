from __future__ import annotations

from typing import List

from fastapi import APIRouter, Body, Depends, HTTPException, Response
from pydantic import Field
from sqlalchemy.orm import Session
from typing_extensions import Annotated

from ..auth import current_player
from ..db import get_db
from ..models import GameSession, Player, SessionMetric, now
from ..ratelimit import limit_writes
from ..schemas import MetricIn, SessionCreate, SessionCreated, SessionEnd, SessionOut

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
    db.commit()
    return SessionOut.model_validate(s)
