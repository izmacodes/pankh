"""
Motion-aware inference scheduler (same policy as game/src/adapt/scheduler.ts).
Smoothed landmark velocity → 10 / 20 / 30 Hz; instant 30 Hz on any action-signal onset;
if p95 end-to-end latency exceeds the budget the floor rate is raised.
Fewer inferences while the player is calm → lower NPU/CPU load on long sessions.
"""
from __future__ import annotations

from collections import deque
from typing import Deque

import numpy as np


class LatencyStats:
    def __init__(self, n: int = 120):
        self.buf: Deque[float] = deque(maxlen=n)

    def push(self, ms: float) -> None:
        self.buf.append(ms)

    def p(self, q: float) -> float:
        return float(np.percentile(self.buf, q * 100)) if self.buf else 0.0


class MotionAwareScheduler:
    def __init__(self, v1: float = 0.004, v2: float = 0.012, budget_ms: float = 100.0, alpha: float = 0.3):
        self.v1, self.v2, self.budget, self.alpha = v1, v2, budget_ms, alpha
        self.v = 0.0
        self.floor = 10
        self.min_hz = 10            # the game raises this to 20 while the player is steering
        self.rate = 30
        self.boost_until = 0.0
        self.adaptive = True
        self.last = -1e9
        self.inferences = 0
        self._win_t = 0.0
        self._win_n = 0
        self.per_min = 0.0

    def observe(self, velocity: float, action_onset: bool, p95_ms: float, now: float) -> None:
        self.v = self.alpha * velocity + (1 - self.alpha) * self.v
        if action_onset:
            self.boost_until = now + 0.6
        if p95_ms > self.budget:
            self.floor = min(30, self.floor + 5)
        elif p95_ms < self.budget * 0.5 and self.floor > 10:
            self.floor -= 1
        hz = 10 if self.v < self.v1 else 20 if self.v < self.v2 else 30
        if now < self.boost_until:
            hz = 30
        self.rate = max(hz, self.floor, self.min_hz) if self.adaptive else 30

    def should_infer(self, now: float) -> bool:
        if now - self.last >= 1.0 / self.rate - 0.002:
            self.last = now
            self.inferences += 1
            self._win_n += 1
            if now - self._win_t >= 10:
                self.per_min = self._win_n * 60.0 / (now - self._win_t) if self._win_t else self._win_n * 6.0
                self._win_t, self._win_n = now, 0
            return True
        return False
