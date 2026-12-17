from __future__ import annotations

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import DATABASE_URL

is_sqlite = DATABASE_URL.startswith("sqlite")
engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    connect_args={"check_same_thread": False} if is_sqlite else {},
)

if is_sqlite:
    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_conn, _):  # enforce ON DELETE CASCADE in SQLite
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def migrate() -> None:
    """Create missing tables, then add columns introduced after a database was first created."""
    Base.metadata.create_all(engine)
    have = {c["name"] for c in inspect(engine).get_columns("sessions")}
    new = {"client_id": "VARCHAR(40)", "duration_ms": "INTEGER", "ranked": "BOOLEAN", "rest_prompts": "INTEGER", "accuracy": "FLOAT"}
    with engine.begin() as c:
        for name, kind in new.items():
            if name not in have:
                c.execute(text(f"ALTER TABLE sessions ADD COLUMN {name} {kind}"))
        c.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ux_sessions_client ON sessions (player_id, client_id)"))
