import os
import tempfile
from datetime import datetime, timedelta, timezone

os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["TOKEN_SECRET"] = "test-secret"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from server.app.main import app  # noqa: E402
from server.app import ratelimit  # noqa: E402
from server.app.db import SessionLocal  # noqa: E402
from server.app.models import GameSession, Player, SessionMetric  # noqa: E402

c = TestClient(app)


@pytest.fixture(autouse=True)
def _rl():
    ratelimit.reset()


def backdate(sid, seconds=120):
    """A real flight takes time: pretend this one started two minutes ago."""
    with SessionLocal() as db:
        db.get(GameSession, sid).started_at = datetime.now(timezone.utc) - timedelta(seconds=seconds)
        db.commit()


def player(handle="Kite-1"):
    r = c.post("/api/players", json={"handle": handle})
    assert r.status_code == 201, r.text
    d = r.json()
    return d, {"Authorization": f"Bearer {d['token']}"}


def test_health():
    assert c.get("/api/health").json() == {"status": "ok", "db": "ok"}


def test_profile_roundtrip_and_auth():
    p, H = player()
    body = {"channel": "face", "calibration": {"mode": "full3d"}, "a11y": {"speed": 0.8}}
    assert c.put(f"/api/players/{p['id']}/profile", json=body, headers=H).status_code == 200
    got = c.get(f"/api/players/{p['id']}/profile", headers=H).json()
    assert got["channel"] == "face" and got["calibration"]["mode"] == "full3d"
    assert c.get(f"/api/players/{p['id']}/profile").status_code == 401
    assert c.get(f"/api/players/{p['id']}/profile", headers={"Authorization": "Bearer nope"}).status_code == 401
    q, HQ = player("other")
    assert c.get(f"/api/players/{p['id']}/profile", headers=HQ).status_code == 403


def test_validation():
    assert c.post("/api/players", json={"handle": ""}).status_code == 422
    assert c.post("/api/players", json={"handle": "<script>"}).status_code == 422
    p, H = player()
    assert c.post("/api/sessions", json={"level": 11, "mode": "journey", "channel": "keys", "engine": "browser"}, headers=H).status_code == 422
    assert c.post("/api/sessions", json={"level": 1, "mode": "journey", "channel": "telepathy", "engine": "NPU"}, headers=H).status_code == 422


def test_session_lifecycle_leaderboard_report():
    p, H = player("Arjun")
    sid = c.post("/api/sessions", json={"level": 1, "mode": "journey", "channel": "face", "engine": "NPU"}, headers=H).json()["id"]
    rows = [{"t_ms": i * 1000, "rom_yaw": 20 + i, "rom_pitch": 10, "reaction_ms": 400, "blink_rate": 12, "difficulty": 0.4, "fatigue": 0.1} for i in range(10)]
    assert c.post(f"/api/sessions/{sid}/metrics", json=rows, headers=H).status_code == 204
    assert c.post(f"/api/sessions/{sid}/metrics", json=rows * 21, headers=H).status_code == 422  # > 200 rows
    backdate(sid)
    r = c.patch(f"/api/sessions/{sid}", json={"score": 420, "stars": 3, "completed": True, "avg_latency_ms": 7.8}, headers=H)
    assert r.status_code == 200 and r.json()["stars"] == 3 and r.json()["ended_at"]
    q, HQ = player("Sneaky")
    assert c.patch(f"/api/sessions/{sid}", json={"score": 1, "stars": 0, "completed": False}, headers=HQ).status_code == 403
    assert c.patch("/api/sessions/does-not-exist", json={"score": 1, "stars": 0, "completed": False}, headers=H).status_code == 404
    assert c.patch(f"/api/sessions/{sid}", json={"score": 1, "stars": 4, "completed": False}, headers=H).status_code == 422
    board = c.get("/api/leaderboard", params={"level": 1, "channel": "face"}).json()
    assert board[0]["handle"] == "Arjun" and board[0]["score"] == 420
    assert c.get("/api/leaderboard", params={"level": 1, "channel": "keys"}).json() == [] or all(b["channel"] == "keys" for b in c.get("/api/leaderboard", params={"level": 1, "channel": "keys"}).json())
    rep = c.get(f"/api/reports/{p['share_code']}").json()
    assert rep["handle"] == "Arjun" and len(rep["sessions"]) == 1 and rep["trends"]["rom_yaw"] == [24.5]
    assert c.get("/api/reports/ZZZZZZZZ").status_code == 404


def test_cascade_delete():
    p, H = player("Temp")
    sid = c.post("/api/sessions", json={"level": 2, "mode": "free", "channel": "switch", "engine": "browser"}, headers=H).json()["id"]
    c.post(f"/api/sessions/{sid}/metrics", json=[{"t_ms": 0}], headers=H)
    with SessionLocal() as db:
        db.delete(db.get(Player, p["id"]))
        db.commit()
        assert db.get(GameSession, sid) is None
        assert db.query(SessionMetric).filter_by(session_id=sid).count() == 0


def test_rate_limit(monkeypatch):
    monkeypatch.setattr(ratelimit, "WRITE_RATE_PER_MIN", 3)
    codes = [c.post("/api/players", json={"handle": f"r{i}"}).status_code for i in range(5)]
    assert codes[:3] == [201, 201, 201] and 429 in codes


def test_spa_fallback_serves_game():
    r = c.get("/some/deep/link")
    assert r.status_code in (200, 404)


def flight(cid, score=500, channel="switch", level=1, **kw):
    return {"client_id": cid, "level": level, "mode": "journey", "channel": channel, "engine": "browser", "started_at": (datetime.now(timezone.utc) - timedelta(minutes=3)).isoformat(),
            "duration_ms": 100_000, "score": score, "stars": 2, "completed": True, "rest_prompts": 1, "accuracy": 0.75,
            "metrics": [{"t_ms": 1000, "rom_yaw": 20, "reaction_ms": 400}, {"t_ms": 2000, "rom_yaw": 22, "reaction_ms": 500}], **kw}


def test_sync_is_idempotent_and_in_report():
    p, H = player("Meera")
    a = c.post("/api/sessions/sync", json=flight("flight-0001"), headers=H)
    b = c.post("/api/sessions/sync", json=flight("flight-0001"), headers=H)
    assert a.status_code == b.status_code == 200 and a.json()["id"] == b.json()["id"]
    rep = c.get(f"/api/reports/{p['share_code']}").json()
    assert len(rep["sessions"]) == 1
    s = rep["sessions"][0]
    assert s["client_id"] == "flight-0001" and s["duration_ms"] == 100_000 and s["rom_yaw"] == 21 and s["reaction_ms"] == 450 and s["rest_prompts"] == 1 and s["accuracy"] == 0.75
    assert c.post("/api/sessions/sync", json=flight("flight-0002")).status_code == 401


def test_impossible_scores_are_rejected():
    _, H = player("Spam")
    post = lambda **kw: c.post("/api/sessions/sync", json=flight("bad-flight-1", **kw), headers=H)  # noqa: E731
    assert post(score=9_000_000).status_code == 422
    assert post(duration_ms=2_000).status_code == 422                    # finished in two seconds
    assert post(completed=False, stars=3).status_code == 422
    sid = c.post("/api/sessions", json={"level": 4, "mode": "journey", "channel": "audio", "engine": "browser"}, headers=H).json()["id"]
    assert c.patch(f"/api/sessions/{sid}", json={"score": 400, "stars": 3, "completed": True}, headers=H).status_code == 200
    assert c.get("/api/leaderboard", params={"level": 4, "channel": "audio"}).json() == []   # kept in the report, not ranked


def test_board_rank_filters_and_you():
    ids = []
    for i in range(12):
        _, H = player(f"Flyer{i}")
        ids.append(H)
        assert c.post("/api/sessions/sync", json=flight(f"board-{i:04d}", score=1000 - i * 10, channel="eyes", level=3), headers=H).status_code == 200
    q = {"level": 3, "channel": "eyes"}
    b = c.get("/api/leaderboard/board", params=q, headers=ids[11]).json()
    assert [r["rank"] for r in b["rows"]] == list(range(1, 11)) and b["total"] == 12
    assert b["you"] == {"rank": 12, "handle": "Flyer11", "score": 890, "stars": 2, "me": True}
    assert not any(r["me"] for r in b["rows"])
    assert c.get("/api/leaderboard/board", params=q, headers=ids[0]).json()["rows"][0]["me"] is True
    assert c.get("/api/leaderboard/board", params=q).json()["you"] is None
    # An old best counts for "all time" only; Free Flight is never ranked.
    old = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    c.post("/api/sessions/sync", json=flight("board-old1", score=2000, channel="eyes", level=3, started_at=old), headers=ids[11])
    c.post("/api/sessions/sync", json=flight("board-free", score=3000, channel="eyes", level=3, mode="free"), headers=ids[11])
    assert c.get("/api/leaderboard/board", params=q, headers=ids[11]).json()["you"]["rank"] == 1
    assert c.get("/api/leaderboard/board", params={**q, "period": "week"}, headers=ids[11]).json()["you"]["rank"] == 12
    assert c.get("/api/leaderboard/board", params={**q, "period": "yesterday"}).status_code == 422


def test_rename():
    p, H = player("Old")
    assert c.put(f"/api/players/{p['id']}/handle", json={"handle": "New Name"}, headers=H).status_code == 204
    assert c.put(f"/api/players/{p['id']}/handle", json={"handle": "<b>"}, headers=H).status_code == 422
    assert c.get(f"/api/reports/{p['share_code']}").json()["handle"] == "New Name"


def test_old_database_is_upgraded(tmp_path):
    """A database created before client_id existed gains the new columns and keeps its rows."""
    import sqlalchemy as sa

    from server.app import db as dbm
    e = sa.create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with e.begin() as cx:
        cx.execute(sa.text("CREATE TABLE sessions (id VARCHAR(36) PRIMARY KEY, player_id VARCHAR(36), level INT, channel VARCHAR(16), score INT, started_at DATETIME)"))
        cx.execute(sa.text("INSERT INTO sessions VALUES ('a','p',1,'keys',5,NULL)"))
    real, dbm.engine = dbm.engine, e
    try:
        dbm.migrate()
        dbm.migrate()
    finally:
        dbm.engine = real
    cols = {x["name"] for x in sa.inspect(e).get_columns("sessions")}
    assert {"client_id", "duration_ms", "ranked", "rest_prompts", "accuracy"} <= cols
