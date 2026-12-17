from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import GameSession, Player, SessionMetric
from ..schemas import Report, SessionOut

router = APIRouter(tags=["reports"])


@router.get("/reports/{share_code}", response_model=Report)
def report(share_code: str, db: Session = Depends(get_db)):
    """Caregiver view by share code: sessions + per-session trends (range of motion, reaction). Not a medical measure."""
    p = db.execute(select(Player).where(Player.share_code == share_code.upper()[:8])).scalar_one_or_none()
    if not p:
        raise HTTPException(404, "not found")
    sessions = db.execute(select(GameSession).where(GameSession.player_id == p.id).order_by(GameSession.started_at.desc()).limit(100)).scalars().all()
    agg = db.execute(
        select(SessionMetric.session_id, func.avg(SessionMetric.rom_yaw), func.avg(SessionMetric.rom_pitch), func.avg(SessionMetric.reaction_ms))
        .where(SessionMetric.session_id.in_([s.id for s in sessions] or [""]))
        .group_by(SessionMetric.session_id)
    ).all()
    by = {sid: (y, pt, r) for sid, y, pt, r in agg}
    chrono = [s for s in reversed(sessions) if s.id in by]
    trends = {
        "rom_yaw": [round(by[s.id][0] or 0, 3) for s in chrono],
        "rom_pitch": [round(by[s.id][1] or 0, 3) for s in chrono],
        "reaction_ms": [round(by[s.id][2] or 0, 1) for s in chrono],
    }
    out = []
    for s in sessions:
        o = SessionOut.model_validate(s)
        o.rom_yaw, o.rom_pitch, o.reaction_ms = by.get(s.id, (None, None, None))
        out.append(o)
    return Report(handle=p.handle, sessions=out, trends=trends)
