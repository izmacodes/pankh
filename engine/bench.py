"""
Reproducible on-device benchmark (the "measurable demonstration").

  python bench.py                     # all devices × precisions on bench/clip.mp4 (or camera / --source)
  python bench.py --frames 300 --source ../bench/clip.mp4
  python bench.py --scheduler         # fixed 30 Hz vs motion-aware scheduler on the same clip
  python bench.py --record 300        # record a 300-frame test clip from the webcam first

Writes bench/results.csv (+ chart.png if matplotlib is installed) with the exact machine,
OpenVINO version and device names. Never put numbers on slides you didn't measure.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import math
import platform
import time
from pathlib import Path
from typing import Dict, List, Optional

import cv2
import numpy as np
import openvino as ov
import psutil

from scheduler import MotionAwareScheduler
from signals import motion
from vision import MODELS, VisionPipeline

BENCH = Path(__file__).resolve().parent.parent / "bench"


def synthetic_motion(img: np.ndarray, n: int) -> List[np.ndarray]:
    """Frames from one still image with head-like motion: calm periods + quick turns (for scheduler tests)."""
    h, w = img.shape[:2]
    out = []
    for i in range(n):
        t = i / 30.0
        phase = t % 10
        a = 0.0 if phase < 6 else math.sin((phase - 6) * math.pi) * 12   # 6 s still, 4 s moving
        dx = 0.0 if phase < 6 else math.sin((phase - 6) * 2 * math.pi) * 40
        M = cv2.getRotationMatrix2D((w / 2, h / 3), a, 1.0)
        M[0, 2] += dx
        out.append(cv2.warpAffine(img, M, (w, h), borderMode=cv2.BORDER_REPLICATE))
    return out


def load_frames(n: int, source: Optional[str] = None) -> (List[np.ndarray], str):
    src = Path(source) if source else BENCH / "clip.mp4"
    if src.exists() and src.suffix.lower() in (".jpg", ".jpeg", ".png"):
        return synthetic_motion(cv2.imread(str(src)), n), f"synthetic-motion:{src.name}"
    if src.exists():
        cap, frames = cv2.VideoCapture(str(src)), []
        while len(frames) < n:
            ok, f = cap.read()
            if not ok:
                if not frames:
                    break
                cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                continue
            frames.append(f)
        if frames:
            return frames, f"clip:{src.name}"
    cap = cv2.VideoCapture(0)
    frames = []
    while len(frames) < n:
        ok, f = cap.read()
        if not ok:
            break
        frames.append(f)
    cap.release()
    if not frames:
        raise RuntimeError("no frames: record a clip with --record, or pass --source")
    return frames, "camera-live"


def record(n: int) -> Path:
    BENCH.mkdir(exist_ok=True)
    cap = cv2.VideoCapture(0)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
    out = cv2.VideoWriter(str(BENCH / "clip.mp4"), cv2.VideoWriter_fourcc(*"mp4v"), 30, (640, 480))
    for _ in range(n):
        ok, f = cap.read()
        if ok:
            out.write(cv2.resize(f, (640, 480)))
    out.release()
    cap.release()
    return BENCH / "clip.mp4"


def bench_one(device: str, precision: str, frames: List[np.ndarray]) -> Dict:
    pipe = VisionPipeline(device, precision)
    for f in frames[:10]:
        pipe.process(f)                        # warm-up (compile caches, first detections)
    proc = psutil.Process()
    proc.cpu_percent(None)
    lat, t0 = [], time.perf_counter()
    for f in frames:
        lat.append(pipe.process(f)["lat_ms"])
    total = time.perf_counter() - t0
    cpu = proc.cpu_percent(None) / psutil.cpu_count()
    return {
        "device": pipe.active_device, "requested": device, "precision": precision,
        "p50_ms": round(float(np.percentile(lat, 50)), 2), "p95_ms": round(float(np.percentile(lat, 95)), 2),
        "fps": round(len(frames) / total, 1), "cpu_pct": round(cpu, 1), "frames": len(frames),
        "full_name": _name(pipe.core, pipe.active_device),
    }


def _name(core: ov.Core, dev: str) -> str:
    try:
        return str(core.get_property(dev.split(":")[0].split(",")[0], "FULL_DEVICE_NAME"))
    except Exception:
        return dev


def precisions() -> List[str]:
    p = ["FP16", "FP32"]
    if (MODELS / "face_landmarks_detector_int8.xml").exists():
        p.append("INT8")
    return p


def run_bench(n: int = 300, source: Optional[str] = None, devices: Optional[List[str]] = None, frames=None) -> List[Dict]:
    if frames is None:
        frames, src = load_frames(n, source)
    else:
        src = "provided"
    devs = devices or [d for d in ("CPU", "GPU", "NPU") if any(a.startswith(d) for a in ov.Core().available_devices)]
    rows = []
    for d in devs:
        for p in precisions():
            if d == "NPU" and p == "FP32":
                continue  # NPU computes in FP16/INT8
            try:
                r = bench_one(d, p, frames)
                r["source"] = src
                rows.append(r)
                print(f"{d:4} {p:5} p50 {r['p50_ms']:6.2f} ms  p95 {r['p95_ms']:6.2f} ms  {r['fps']:6.1f} FPS  CPU {r['cpu_pct']:5.1f}%  [{r['device']}]")
            except Exception as e:
                print(f"{d} {p}: skipped ({e})")
    write_csv(rows)
    return rows


def write_csv(rows: List[Dict], name: str = "results.csv") -> None:
    if not rows:
        return
    BENCH.mkdir(exist_ok=True)
    meta = {"timestamp": dt.datetime.now().isoformat(timespec="seconds"), "machine": f"{platform.node()} | {platform.processor() or platform.machine()} | {platform.system()} {platform.release()}", "openvino": ov.get_version()}
    path = BENCH / name
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()) + list(meta.keys()))
        w.writeheader()
        for r in rows:
            w.writerow({**r, **meta})
    print("wrote", path)
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        if "p50_ms" in rows[0]:
            labels = [f"{r['requested']} {r['precision']}" for r in rows]
            fig, ax = plt.subplots(figsize=(7, 3.5))
            ax.barh(labels, [r["p50_ms"] for r in rows], color=["#5ce1e6" if "NPU" in l else "#e08a1e" if "GPU" in l else "#8a84d8" for l in labels])
            ax.set_xlabel("p50 latency per frame (ms) — lower is better")
            ax.set_title(f"PANKH face pipeline · OpenVINO {ov.get_version().split('-')[0]}")
            fig.text(0.01, 0.01, f"measured on {meta['machine']}", fontsize=6)
            fig.tight_layout()
            fig.savefig(BENCH / "chart.png", dpi=150)
    except ImportError:
        pass


def scheduler_compare(n: int = 1800, source: Optional[str] = None, device: str = "CPU") -> List[Dict]:
    """Same clip, fixed 30 Hz vs motion-aware: inferences/min, CPU %, p95 steering staleness."""
    frames, src = load_frames(n, source)
    rows = []
    for adaptive in (False, True):
        pipe, sch = VisionPipeline(device), MotionAwareScheduler()
        sch.adaptive = adaptive
        proc = psutil.Process()
        proc.cpu_percent(None)
        prev, count, stale, last_inf, lat = None, 0, [], 0.0, []
        t_start = time.perf_counter()
        for i, f in enumerate(frames):
            t = i / 30.0                               # clip time (30 FPS)
            target = t_start + t
            while time.perf_counter() < target:        # real-time pacing so CPU% is meaningful
                time.sleep(0.001)
            if sch.should_infer(t):
                r = pipe.process(f)
                lat.append(r["lat_ms"])
                count += 1
                last_inf = t
                v = motion(prev, r["lm"]) if r["face"] else 0.0
                prev = r.get("lm")
                sch.observe(v, False, float(np.percentile(lat[-60:], 95)), t)
            stale.append((t - last_inf) * 1000)
        dur = len(frames) / 30.0
        rows.append({"mode": "motion-aware" if adaptive else "fixed-30Hz", "device": pipe.active_device, "inferences_per_min": round(count * 60 / dur, 1),
                     "cpu_pct": round(proc.cpu_percent(None) / psutil.cpu_count(), 2), "p95_staleness_ms": round(float(np.percentile(stale, 95)), 1),
                     "p50_latency_ms": round(float(np.percentile(lat, 50)), 2), "frames": len(frames), "source": src})
        print(rows[-1])
    write_csv(rows, "scheduler.csv")
    return rows


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--frames", type=int, default=300)
    ap.add_argument("--source")
    ap.add_argument("--devices", nargs="*")
    ap.add_argument("--scheduler", action="store_true")
    ap.add_argument("--record", type=int)
    a = ap.parse_args()
    if a.record:
        print("recorded", record(a.record))
    elif a.scheduler:
        scheduler_compare(max(a.frames, 900), a.source, (a.devices or ["NPU" if "NPU" in ov.Core().available_devices else "CPU"])[0])
    else:
        run_bench(a.frames, a.source, a.devices)
