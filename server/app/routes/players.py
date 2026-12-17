from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..auth import current_player, hash_token, new_share_code, new_token
from ..db import get_db
from ..models import Player, Profile, new_id
from ..ratelimit import limit_writes
from ..schemas import HandleIn, PlayerCreate, PlayerCreated, ProfileIn, ProfileOut

router = APIRouter(tags=["players"])


@router.post("/players", response_model=PlayerCreated, status_code=201, dependencies=[Depends(limit_writes)])
def create_player(body: PlayerCreate, db: Session = Depends(get_db)):
    pid = new_id()
    token = f"{pid}.{new_token()}"
    for _ in range(5):  # retry on the (very unlikely) share-code collision
        p = Player(id=pid, handle=body.handle.strip(), token_hash=hash_token(token), share_code=new_share_code())
        db.add(p)
        try:
            db.commit()
            return PlayerCreated(id=p.id, token=token, share_code=p.share_code)
        except IntegrityError:
            db.rollback()
    raise HTTPException(500, "could not allocate share code")


def _own(pid: str, me: Player) -> None:
    if pid != me.id:
        raise HTTPException(403, "not your profile")


@router.get("/players/{pid}/profile", response_model=ProfileOut)
def get_profile(pid: str, me: Player = Depends(current_player), db: Session = Depends(get_db)):
    _own(pid, me)
    prof = db.get(Profile, pid)
    if not prof:
        return ProfileOut()
    return ProfileOut(channel=prof.channel, calibration=prof.calibration, a11y=prof.a11y, updated_at=prof.updated_at)


@router.put("/players/{pid}/profile", response_model=ProfileOut, dependencies=[Depends(limit_writes)])
def put_profile(pid: str, body: ProfileIn, me: Player = Depends(current_player), db: Session = Depends(get_db)):
    _own(pid, me)
    prof = db.get(Profile, pid) or Profile(player_id=pid)
    prof.channel, prof.calibration, prof.a11y = body.channel, body.calibration, body.a11y
    db.add(prof)
    db.commit()
    return ProfileOut(channel=prof.channel, calibration=prof.calibration, a11y=prof.a11y, updated_at=prof.updated_at)


@router.put("/players/{pid}/handle", status_code=204, dependencies=[Depends(limit_writes)])
def rename(pid: str, body: HandleIn, me: Player = Depends(current_player), db: Session = Depends(get_db)):
    _own(pid, me)
    me.handle = body.handle.strip()
    db.commit()
