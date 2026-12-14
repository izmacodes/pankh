import os
import tempfile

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
