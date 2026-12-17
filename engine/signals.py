"""
Pure-numpy signal processing for the Edge Engine (no OpenVINO needed → unit-testable).
Turns 478 face landmarks (+ optional 52 blendshapes) into the same 14 named signals the
browser uses, so Ability Discovery behaves identically on either perception path.
"""
from __future__ import annotations

import math
from typing import Dict, List, Optional, Sequence

import numpy as np

SIGNALS = ["headYaw", "headPitch", "headRoll", "browUp", "browOuterL", "browOuterR", "jawOpen",
           "mouthShift", "smileL", "smileR", "cheekPuff", "gazeH", "blinkL", "blinkR"]

# MediaPipe face-mesh indices
L_EYE = [33, 160, 158, 133, 153, 144]     # p1..p6 (image-left eye = subject's right)
R_EYE = [362, 385, 387, 263, 373, 380]
PREVIEW_IDX = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 70, 63, 105, 66, 107, 55, 65, 52, 53, 46, 300, 293, 334, 296, 336, 285, 295, 282, 283, 276, 33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466, 468, 473, 1, 2, 98, 327, 168, 6, 197, 195, 5, 4, 61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185, 78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]
MOTION_IDX = [1, 33, 263, 61, 291, 152, 10]

# 146-landmark subset fed to MediaPipe's blendshape model (face_blendshapes_graph).
BLENDSHAPE_SUBSET = [
    0, 1, 4, 5, 6, 7, 8, 10, 13, 14, 17, 21, 33, 37, 39, 40, 46, 52, 53, 54, 55, 58, 61, 63, 65, 66, 67, 70, 78, 80,
    81, 82, 84, 87, 88, 91, 93, 95, 103, 105, 107, 109, 127, 132, 133, 136, 144, 145, 146, 148, 149, 150, 152, 153, 154, 155, 157, 158, 159, 160,
    161, 162, 163, 168, 172, 173, 176, 178, 181, 185, 191, 195, 197, 234, 246, 249, 251, 263, 267, 269, 270, 276, 282, 283, 284, 285, 288, 291, 293, 295,
    296, 297, 300, 308, 310, 311, 312, 314, 317, 318, 321, 323, 324, 332, 334, 336, 338, 356, 361, 362, 365, 373, 374, 375, 377, 378, 379, 380, 381, 382,
    384, 385, 386, 387, 388, 389, 390, 397, 398, 400, 402, 405, 409, 415, 454, 466, 468, 469, 470, 471, 472, 473, 474, 475, 476, 477,
]
BLENDSHAPE_NAMES = [
    "_neutral", "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight", "cheekPuff", "cheekSquintLeft", "cheekSquintRight",
    "eyeBlinkLeft", "eyeBlinkRight", "eyeLookDownLeft", "eyeLookDownRight", "eyeLookInLeft", "eyeLookInRight", "eyeLookOutLeft", "eyeLookOutRight",
    "eyeLookUpLeft", "eyeLookUpRight", "eyeSquintLeft", "eyeSquintRight", "eyeWideLeft", "eyeWideRight", "jawForward", "jawLeft", "jawOpen", "jawRight",
    "mouthClose", "mouthDimpleLeft", "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight", "mouthFunnel", "mouthLeft", "mouthLowerDownLeft",
    "mouthLowerDownRight", "mouthPressLeft", "mouthPressRight", "mouthPucker", "mouthRight", "mouthRollLower", "mouthRollUpper", "mouthShrugLower",
    "mouthShrugUpper", "mouthSmileLeft", "mouthSmileRight", "mouthStretchLeft", "mouthStretchRight", "mouthUpperUpLeft", "mouthUpperUpRight",
    "noseSneerLeft", "noseSneerRight",
]


def ear(p: np.ndarray) -> float:
    """Eye Aspect Ratio (Soukupová & Čech, 2016) from 6 eye points p1..p6 (x, y)."""
    d = lambda a, b: float(np.linalg.norm(p[a, :2] - p[b, :2]))  # noqa: E731
    return (d(1, 5) + d(2, 4)) / (2.0 * d(0, 3) + 1e-9)


def head_pose(lm: np.ndarray) -> Dict[str, float]:
    """Yaw/pitch/roll (degrees) from 3D landmarks: an orthonormal face frame from eye-line and chin→forehead."""
    right = lm[263] - lm[33]
    up = lm[10] - lm[152]
    up = up * np.array([1.0, -1.0, 1.0])      # image y points down
    right = right * np.array([1.0, -1.0, 1.0])
    right /= np.linalg.norm(right) + 1e-9
    up = up - right * float(np.dot(up, right))
    up /= np.linalg.norm(up) + 1e-9
    fwd = np.cross(right, up)
    yaw = math.degrees(math.atan2(-fwd[0], fwd[2]))   # same sign as the browser: negative = nose toward the image's left side
    pitch = math.degrees(math.asin(max(-1.0, min(1.0, fwd[1]))))
    roll = math.degrees(math.atan2(right[1], right[0]))
    return {"headYaw": yaw, "headPitch": pitch, "headRoll": roll}


def geometric_signals(lm: np.ndarray) -> Dict[str, float]:
    """Landmark-geometry signals (fallback when the blendshape model is unavailable). Roughly 0..1 like blendshapes."""
    iod = float(np.linalg.norm(lm[33, :2] - lm[263, :2])) + 1e-9
    el, er = ear(lm[L_EYE]), ear(lm[R_EYE])
    mar = float(np.linalg.norm(lm[13, :2] - lm[14, :2])) / (float(np.linalg.norm(lm[78, :2] - lm[308, :2])) + 1e-9)
    brow_l = float(np.linalg.norm(lm[105, :2] - lm[159, :2])) / iod
    brow_r = float(np.linalg.norm(lm[334, :2] - lm[386, :2])) / iod
    mid_mouth = (lm[61, :2] + lm[291, :2]) / 2
    shift = float(mid_mouth[0] - lm[1, 0]) / iod
    lip_c = (lm[13, 1] + lm[14, 1]) / 2
    smile_l = float(lip_c - lm[61, 1]) / iod
    smile_r = float(lip_c - lm[291, 1]) / iod
    width = float(np.linalg.norm(lm[234, :2] - lm[454, :2])) / iod
    gaze = 0.0
    if lm.shape[0] >= 478:
        def g(iris: int, a: int, b: int) -> float:
            return (float(lm[iris, 0] - lm[a, 0]) / (float(lm[b, 0] - lm[a, 0]) + 1e-9)) - 0.5
        gaze = (g(468, 33, 133) + g(473, 362, 263)) / 2
    clamp = lambda v: max(0.0, min(1.0, v))  # noqa: E731
    return {
        "browUp": clamp((brow_l + brow_r) / 2 * 2.5 - 0.6), "browOuterL": clamp(brow_l * 2.5 - 0.6), "browOuterR": clamp(brow_r * 2.5 - 0.6),
        "jawOpen": clamp(mar * 1.4), "mouthShift": max(-1.0, min(1.0, shift * 3)),
        "smileL": clamp(smile_l * 4), "smileR": clamp(smile_r * 4), "cheekPuff": clamp((width - 2.0) * 1.5),
        "gazeH": max(-1.0, min(1.0, gaze * 2)),
        "blinkL": clamp(1 - el / 0.3), "blinkR": clamp(1 - er / 0.3),
    }


def blendshapes_to_signals(scores: Sequence[float]) -> Dict[str, float]:
    bs = {n: float(s) for n, s in zip(BLENDSHAPE_NAMES, scores)}
    g = lambda k: bs.get(k, 0.0)  # noqa: E731
    return {
        "browUp": g("browInnerUp"), "browOuterL": g("browOuterUpLeft"), "browOuterR": g("browOuterUpRight"),
        "jawOpen": g("jawOpen"), "mouthShift": g("mouthLeft") - g("mouthRight"),
        "smileL": g("mouthSmileLeft"), "smileR": g("mouthSmileRight"), "cheekPuff": g("cheekPuff"),
        "gazeH": (g("eyeLookOutLeft") + g("eyeLookInRight")) / 2 - (g("eyeLookInLeft") + g("eyeLookOutRight")) / 2,
        "blinkL": g("eyeBlinkLeft"), "blinkR": g("eyeBlinkRight"),
    }


def motion(prev: Optional[np.ndarray], cur: np.ndarray) -> float:
    """Mean key-point displacement per frame, normalised by face width (scheduler input)."""
    if prev is None:
        return 0.0
    fw = float(np.linalg.norm(cur[234, :2] - cur[454, :2])) + 1e-9
    return float(np.mean(np.linalg.norm(cur[MOTION_IDX, :2] - prev[MOTION_IDX, :2], axis=1))) / fw


class OneEuro:
    """1€ filter (Casiez et al., CHI 2012)."""

    def __init__(self, min_cutoff: float = 1.0, beta: float = 0.02, d_cutoff: float = 1.0):
        self.mc, self.beta, self.dc = min_cutoff, beta, d_cutoff
        self.x: Optional[float] = None
        self.dx = 0.0
        self.t = 0.0

    @staticmethod
    def _a(cut: float, dt: float) -> float:
        tau = 1.0 / (2 * math.pi * cut)
        return 1.0 / (1.0 + tau / dt)

    def __call__(self, x: float, t: float) -> float:
        if self.x is None:
            self.x, self.t = x, t
            return x
        dt = max(1e-3, t - self.t)
        self.t = t
        dx = (x - self.x) / dt
        ad = self._a(self.dc, dt)
        self.dx = ad * dx + (1 - ad) * self.dx
        a = self._a(self.mc + self.beta * abs(self.dx), dt)
        self.x = a * x + (1 - a) * self.x
        return self.x


class BlinkDetector:
    """Personal-baseline deliberate blink: closed if EAR < μ − kσ; fires once if closed ≥ long_ms."""

    def __init__(self, long_ms: float = 400, k: float = 3.0, baseline_n: int = 90, refractory_s: float = 0.5):
        self.long_ms, self.k, self.n, self.refr = long_ms, k, baseline_n, refractory_s
        self.base: List[float] = []
        self.closed_at: Optional[float] = None
        self.cool = 0.0

    def update(self, e: float, now: float) -> bool:
        if len(self.base) < self.n:
            self.base.append(e)
            return False
        mu = float(np.mean(self.base))
        sd = max(float(np.std(self.base)), 0.06 * mu)  # σ floor: a perfectly steady baseline must not make noise look "closed"
        closed = e < mu - self.k * sd
        if closed and self.closed_at is None:
            self.closed_at = now
        if not closed:
            fired = self.closed_at is not None and (now - self.closed_at) * 1000 >= self.long_ms and now > self.cool
            self.closed_at = None
            if fired:
                self.cool = now + self.refr
                return True
        return False
