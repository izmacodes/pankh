"""Tables: players, profiles, sessions, session_metrics. Only nicknames + numeric metrics — no PII, no media."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import JSON, BigInteger, Boolean, CheckConstraint, DateTime, Float, ForeignKey, Index, Integer, SmallInteger, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base

JSONType = JSON().with_variant(JSONB(), "postgresql")
CHANNELS = ("head", "eyes", "voice", "switch", "keys", "audio", "face", "coop")


def now() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class Player(Base):
    __tablename__ = "players"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    handle: Mapped[str] = mapped_column(String(24), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    share_code: Mapped[str] = mapped_column(String(8), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    profile: Mapped[Optional["Profile"]] = relationship(back_populates="player", cascade="all, delete-orphan", passive_deletes=True)
    sessions: Mapped[List["GameSession"]] = relationship(back_populates="player", cascade="all, delete-orphan", passive_deletes=True)


class Profile(Base):
    __tablename__ = "profiles"
    player_id: Mapped[str] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"), primary_key=True)
    channel: Mapped[str] = mapped_column(String(16), default="keys")
    calibration: Mapped[Optional[dict]] = mapped_column(JSONType, nullable=True)
    a11y: Mapped[Optional[dict]] = mapped_column(JSONType, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)
    player: Mapped[Player] = relationship(back_populates="profile")
    __table_args__ = (CheckConstraint(f"channel IN {CHANNELS}", name="ck_profile_channel"),)


class GameSession(Base):
    __tablename__ = "sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    player_id: Mapped[str] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"), nullable=False)
    level: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    mode: Mapped[str] = mapped_column(String(12), nullable=False)
    channel: Mapped[str] = mapped_column(String(16), nullable=False)
    engine: Mapped[str] = mapped_column(String(12), nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    score: Mapped[int] = mapped_column(Integer, default=0)
    stars: Mapped[int] = mapped_column(SmallInteger, default=0)
    completed: Mapped[bool] = mapped_column(Boolean, default=False)
    avg_latency_ms: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    client_id: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)   # id made on the device: a retried sync never duplicates
    duration_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    ranked: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True, default=True)   # False = kept in the report, not on the boards
    rest_prompts: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    accuracy: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    player: Mapped[Player] = relationship(back_populates="sessions")
    metrics: Mapped[List["SessionMetric"]] = relationship(back_populates="session", cascade="all, delete-orphan", passive_deletes=True)
    __table_args__ = (
        CheckConstraint("level BETWEEN 1 AND 10", name="ck_session_level"),
        CheckConstraint("score >= 0", name="ck_session_score"),
        CheckConstraint("stars BETWEEN 0 AND 3", name="ck_session_stars"),
        CheckConstraint(f"channel IN {CHANNELS}", name="ck_session_channel"),
        Index("ix_sessions_player_started", "player_id", started_at.desc()),
        Index("ix_sessions_board", "level", "channel", score.desc()),
        Index("ux_sessions_client", "player_id", "client_id", unique=True),
    )


class SessionMetric(Base):
    __tablename__ = "session_metrics"
    id: Mapped[int] = mapped_column(BigInteger().with_variant(Integer, "sqlite"), primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False)
    t_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    rom_yaw: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    rom_pitch: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    reaction_ms: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    blink_rate: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    difficulty: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    fatigue: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    session: Mapped[GameSession] = relationship(back_populates="metrics")
    __table_args__ = (
        CheckConstraint("difficulty IS NULL OR (difficulty >= 0 AND difficulty <= 1)", name="ck_metric_difficulty"),
        Index("ix_metrics_session_t", "session_id", "t_ms"),
    )
