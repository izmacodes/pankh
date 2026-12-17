"""
Face perception with OpenVINO™ — the Intel showcase path.

The SAME pretrained networks as the browser (MediaPipe Face Landmarker bundle: BlazeFace detector,
478-point face-mesh, 52 blendshapes) are converted to OpenVINO IR and compiled for the Intel®
Core™ Ultra NPU by default (sustained low-power inference; GPU stays free for rendering), with
automatic per-model fallback NPU → GPU → CPU if a layer is unsupported.

Pipeline per frame: (detect face only when not tracking) → rotated ROI crop → landmarks →
blendshapes → 14 signals. Tracking reuses the previous landmarks' ROI, so the detector rarely runs.
"""
from __future__ import annotations

import math
import platform
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
import openvino as ov

from signals import BLENDSHAPE_SUBSET, PREVIEW_IDX, blendshapes_to_signals, geometric_signals, head_pose

MODELS = Path(__file__).resolve().parent / "models"
NAMES = {"det": "face_detector", "lmk": "face_landmarks_detector", "bs": "face_blendshapes"}


def _anchors() -> np.ndarray:
    """SSD anchors of the BlazeFace short-range model: 16×16×2 (stride 8) + 8×8×6 (strides 16)."""
    out: List[Tuple[float, float]] = []
    for fm, n in ((16, 2), (8, 6)):
        for y in range(fm):
            for x in range(fm):
                out += [((x + 0.5) / fm, (y + 0.5) / fm)] * n
    return np.array(out, dtype=np.float32)


ANCHORS = _anchors()
sigmoid = lambda x: 1.0 / (1.0 + np.exp(-np.clip(x, -60, 60)))  # noqa: E731


DRIVER_HELP = "Update the Intel graphics driver (Windows Update, or Intel Driver & Support Assistant), then start the engine again."


def device_order(device: str, available: List[str]) -> List[str]:
    """Devices to try for one model: the requested one first, then NPU → GPU → CPU, only those present."""
    order = [device] + [d for d in ("NPU", "GPU", "CPU") if d != device]
    return [d for d in order if d == "AUTO" or any(a.startswith(d) for a in available)]


def fallback_note(name: str, tried: str, used: str, err: Exception) -> str:
    """One plain sentence for a player or helper when a model could not run on the preferred chip."""
    why = (str(err).strip().splitlines() or ["unknown error"])[-1][:160]
    help_ = f" {DRIVER_HELP}" if tried.startswith("GPU") else " Update the Intel NPU driver to use it." if tried.startswith("NPU") else ""
    return f"{name}: {tried} could not run this model, using {used} instead.{help_} ({why})"


def model_path(key: str, precision: str = "FP16") -> Path:
    """Prefer converted IR (models/<name>_<prec>.xml), fall back to the original .tflite."""
    name = NAMES[key]
    for p in (MODELS / f"{name}_{precision.lower()}.xml", MODELS / f"{name}_fp16.xml", MODELS / f"{name}.tflite"):
        if p.exists():
            return p
    raise FileNotFoundError(f"{name} not found in {MODELS} — run: python download_models.py")


class VisionPipeline:
    def __init__(self, device: str = "NPU", precision: str = "FP16", use_blendshapes: bool = True):
        self.core = ov.Core()
        self.core.set_property({"CACHE_DIR": str(MODELS / "cache")})  # faster NPU/GPU recompiles
        self.available: List[str] = self.core.available_devices
        self.precision = precision
        self.use_bs = use_blendshapes
        self.devices: Dict[str, str] = {}
        self.notes: List[str] = []                                     # plain messages about fallbacks
        self.roi: Optional[Tuple[float, float, float, float]] = None   # cx, cy, size, angle
        self.det_runs = 0
        self.compile(device)

    # ------------------------------------------------------------ compile / device switch
    def _read(self, key: str) -> ov.Model:
        m = self.core.read_model(str(model_path(key, self.precision)))
        if key == "lmk":
            m.reshape({m.inputs[0].get_any_name(): [1, 256, 256, 3]})  # NPU needs static shapes
        return m

    def _compile_one(self, key: str, device: str) -> Tuple[ov.CompiledModel, str]:
        last_err: Optional[Exception] = None
        tried = ""
        for d in device_order(device, self.available):
            try:
                cfg = {"PERFORMANCE_HINT": "LATENCY"}
                if d.startswith("GPU"):
                    cfg["INFERENCE_PRECISION_HINT"] = "f16" if self.precision != "FP32" else "f32"
                cm = self.core.compile_model(self._read(key), d, cfg)
                actual = d
                if d == "AUTO":
                    try:
                        actual = "AUTO:" + ",".join(cm.get_property("EXECUTION_DEVICES"))
                    except Exception:
                        pass
                if last_err is not None:
                    self.notes.append(fallback_note(NAMES[key], tried, actual, last_err))
                print(f"  {NAMES[key]:<24} → {actual}")
                return cm, actual
            except Exception as e:  # unsupported layer or old driver on this device → next device
                last_err, tried = e, d
        raise RuntimeError(f"could not compile {key}: {last_err}")

    def compile(self, device: str) -> None:
        self.device = device
        self.notes = []
        if platform.system() == "Windows" and not any(a.startswith("GPU") for a in self.available):
            self.notes.append(f"OpenVINO sees no Intel GPU on this PC. If it has Intel graphics, the driver may be too old. {DRIVER_HELP}")
        self.det, self.devices["det"] = self._compile_one("det", device)
        self.lmk, self.devices["lmk"] = self._compile_one("lmk", device)
        self.bs = None
        if self.use_bs:
            try:
                self.bs, self.devices["bs"] = self._compile_one("bs", device)
            except Exception:
                self.bs = None
        self.det_req, self.lmk_req = self.det.create_infer_request(), self.lmk.create_infer_request()
        self.bs_req = self.bs.create_infer_request() if self.bs else None

    @property
    def active_device(self) -> str:
        return self.devices.get("lmk", self.device)

    # ------------------------------------------------------------ stages
    def detect(self, rgb: np.ndarray) -> Optional[Tuple[float, float, float, float]]:
        """BlazeFace → ROI (cx, cy, size, angle) in pixels, or None."""
        self.det_runs += 1
        h, w = rgb.shape[:2]
        s = max(h, w)
        pad = np.zeros((s, s, 3), dtype=rgb.dtype)          # letterbox to square
        oy, ox = (s - h) // 2, (s - w) // 2
        pad[oy:oy + h, ox:ox + w] = rgb
        inp = cv2.resize(pad, (128, 128)).astype(np.float32)[None] / 127.5 - 1.0
        self.det_req.infer({0: inp})
        reg = self.det_req.get_output_tensor(0).data[0]
        cls = self.det_req.get_output_tensor(1).data[0, :, 0]
        i = int(np.argmax(cls))
        if sigmoid(cls[i]) < 0.5:
            return None
        r = reg[i]
        cx, cy = r[0] / 128 + ANCHORS[i, 0], r[1] / 128 + ANCHORS[i, 1]
        bw, bh = r[2] / 128, r[3] / 128
        rex, rey = r[4] / 128 + ANCHORS[i, 0], r[5] / 128 + ANCHORS[i, 1]  # right eye keypoint
        lex, ley = r[6] / 128 + ANCHORS[i, 0], r[7] / 128 + ANCHORS[i, 1]  # left eye keypoint
        angle = math.degrees(math.atan2((ley - rey), (lex - rex)))
        return (cx * s - ox, cy * s - oy, max(bw, bh) * s * 1.5, angle)

    def landmarks(self, rgb: np.ndarray, roi: Tuple[float, float, float, float]) -> Tuple[Optional[np.ndarray], float]:
        cx, cy, size, angle = roi
        M = cv2.getRotationMatrix2D((cx, cy), angle, 256.0 / max(size, 1.0))
        M[0, 2] += 128 - cx
        M[1, 2] += 128 - cy
        patch = cv2.warpAffine(rgb, M, (256, 256), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)
        self.lmk_req.infer({0: patch.astype(np.float32)[None] / 255.0})
        pts = self.lmk_req.get_output_tensor(0).data.reshape(-1, 3).copy()
        presence = float(sigmoid(self.lmk_req.get_output_tensor(1).data.reshape(-1)[0]))
        Minv = cv2.invertAffineTransform(M)
        xy = np.c_[pts[:, :2], np.ones(len(pts))] @ Minv.T
        pts[:, :2] = xy
        pts[:, 2] *= size / 256.0
        return pts, presence

    def blendshapes(self, lm: np.ndarray) -> Optional[np.ndarray]:
        if not self.bs_req:
            return None
        self.bs_req.infer({0: lm[BLENDSHAPE_SUBSET, :2].astype(np.float32)[None]})
        return self.bs_req.get_output_tensor(0).data.reshape(-1).copy()

    @staticmethod
    def roi_from_landmarks(lm: np.ndarray) -> Tuple[float, float, float, float]:
        x0, y0 = lm[:, 0].min(), lm[:, 1].min()
        x1, y1 = lm[:, 0].max(), lm[:, 1].max()
        angle = math.degrees(math.atan2(lm[263, 1] - lm[33, 1], lm[263, 0] - lm[33, 0]))
        return ((x0 + x1) / 2, (y0 + y1) / 2, max(x1 - x0, y1 - y0) * 1.5, angle)

    # ------------------------------------------------------------ full frame
    def process(self, bgr: np.ndarray) -> Dict:
        t0 = time.perf_counter()
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        h, w = rgb.shape[:2]
        lm, presence = None, 0.0
        if self.roi is not None:                      # tracking path (no detector)
            lm, presence = self.landmarks(rgb, self.roi)
            if presence < 0.5:
                self.roi, lm = None, None
        if self.roi is None:
            roi = self.detect(rgb)
            if roi is not None:
                lm, presence = self.landmarks(rgb, roi)
                if presence < 0.5:
                    lm = None
        if lm is None:
            self.roi = None
            return {"face": False, "lat_ms": (time.perf_counter() - t0) * 1000}
        self.roi = self.roi_from_landmarks(lm)
        sig = head_pose(lm)
        bs = self.blendshapes(lm)
        sig.update(blendshapes_to_signals(bs) if bs is not None else geometric_signals(lm))
        prev = (lm[PREVIEW_IDX, :2] / np.array([w, h])).reshape(-1)
        return {
            "face": True, "signals": {k: round(float(v), 4) for k, v in sig.items()},
            "landmarks": [round(float(v), 4) for v in prev], "lm": lm, "presence": presence,
            "lat_ms": (time.perf_counter() - t0) * 1000,
        }
