"""Request/response validation (Pydantic v2). All inputs are bounded."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

Channel = Literal["head", "eyes", "voice", "switch", "keys", "audio", "face", "coop"]
Mode = Literal["journey", "free", "challenge"]


class PlayerCreate(BaseModel):
    handle: str = Field(min_length=1, max_length=24, pattern=r"^[\w\- .]+$")


class PlayerCreated(BaseModel):
    id: str
    token: str
    share_code: str


class ProfileIn(BaseModel):
    channel: Channel = "keys"
    calibration: Optional[Dict[str, Any]] = None
    a11y: Optional[Dict[str, Any]] = None


class ProfileOut(ProfileIn):
    updated_at: Optional[datetime] = None


class SessionCreate(BaseModel):
    level: int = Field(ge=1, le=10)
    mode: Mode
    channel: Channel
    engine: str = Field(min_length=1, max_length=12, pattern=r"^[\w.\-]+$")


class SessionCreated(BaseModel):
    id: str


class SessionEnd(BaseModel):
    score: int = Field(ge=0, le=10_000_000)
    stars: int = Field(ge=0, le=3)
    completed: bool
    avg_latency_ms: Optional[float] = Field(default=None, ge=0, le=100_000)


class SessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    level: int
    mode: str
    channel: str
    engine: str
    started_at: datetime
    ended_at: Optional[datetime]
    score: int
    stars: int
    completed: bool
    avg_latency_ms: Optional[float]
    client_id: Optional[str] = None
    duration_ms: Optional[int] = None
    rest_prompts: Optional[int] = None
    accuracy: Optional[float] = None
    rom_yaw: Optional[float] = None
    rom_pitch: Optional[float] = None
    reaction_ms: Optional[float] = None


class MetricIn(BaseModel):
    t_ms: int = Field(ge=0, le=86_400_000)
    rom_yaw: Optional[float] = Field(default=None, ge=0, le=1000)
    rom_pitch: Optional[float] = Field(default=None, ge=0, le=1000)
    reaction_ms: Optional[float] = Field(default=None, ge=0, le=60_000)
    blink_rate: Optional[float] = Field(default=None, ge=0, le=1000)
    difficulty: Optional[float] = Field(default=None, ge=0, le=1)
    fatigue: Optional[float] = Field(default=None, ge=0, le=1000)


class SessionSync(BaseModel):
    """One finished flight, sent whole. Safe to resend: client_id makes it idempotent."""
    client_id: str = Field(min_length=8, max_length=40, pattern=r"^[\w\-]+$")
    level: int = Field(ge=1, le=10)
    mode: Mode
    channel: Channel
    engine: str = Field(min_length=1, max_length=12, pattern=r"^[\w.\-]+$")
    started_at: datetime
    duration_ms: int = Field(ge=0, le=86_400_000)
    score: int = Field(ge=0, le=10_000_000)
    stars: int = Field(ge=0, le=3)
    completed: bool
    avg_latency_ms: Optional[float] = Field(default=None, ge=0, le=100_000)
    rest_prompts: int = Field(default=0, ge=0, le=1000)
    accuracy: Optional[float] = Field(default=None, ge=0, le=1)
    metrics: List[MetricIn] = Field(default_factory=list, max_length=400)


class HandleIn(BaseModel):
    handle: str = Field(min_length=1, max_length=24, pattern=r"^[\w\- .]+$")


class LeaderRow(BaseModel):
    handle: str
    score: int
    stars: int
    channel: str


class BoardRow(BaseModel):
    rank: int
    handle: str
    score: int
    stars: int
    me: bool = False


class Board(BaseModel):
    rows: List[BoardRow]
    you: Optional[BoardRow] = None
    total: int


class Report(BaseModel):
    handle: str
    sessions: List[SessionOut]
    trends: Dict[str, List[float]]
