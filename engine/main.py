"""
PANKH Edge Engine — local, private, offline perception for the game on Intel® AI PCs.

  python main.py                      # webcam, NPU if present (else GPU/CPU)
  python main.py --device GPU --voice # + offline Whisper voice commands
  python main.py --source ../bench/clip.mp4   # replay a recorded clip (demo / testing)

Binds to 127.0.0.1 only and checks the WebSocket Origin, so no other website can read face data.
Streams numeric signals (never frames) on ws://127.0.0.1:8765/intents.
"""
from __future__ import annotations

import argparse
import asyncio
import fnmatch
import json
import os
import platform
import re
import sys
import threading
from contextlib import asynccontextmanager
import time
from pathlib import Path
from typing import Dict, List, Optional, Set

import cv2
import numpy as np
import openvino as ov
import psutil
import uvicorn
from fastapi import FastAPI, HTTPException, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench import run_bench, synthetic_motion  # noqa: E402
from scheduler import LatencyStats, MotionAwareScheduler  # noqa: E402
from signals import BlinkDetector, OneEuro, ear, L_EYE, R_EYE, motion  # noqa: E402
from vision import MODELS, VisionPipeline  # noqa: E402

# The game on this PC may use any port (5180 in PANKH.exe, 8001 with run.bat, or a free one).
LOCAL_ORIGIN = r"http://(localhost|127\.0\.0\.1)(:\d{1,5})?"
DEFAULT_ORIGINS = ["https://pankh-m6b3.onrender.com"]
ACTION_KEYS = ("blinkL", "blinkR", "jawOpen", "browUp", "cheekPuff", "smileL", "smileR")


def origin_regex(origins: List[str]) -> str:
    return "|".join([rf"(?:{LOCAL_ORIGIN})\Z"] + [fnmatch.translate(o) for o in origins])


def origin_allowed(origin: str, origins: List[str]) -> bool:
    return bool(origin) and re.match(origin_regex(origins), origin) is not None


class DeviceIn(BaseModel):
    device: str


class SchedIn(BaseModel):
    mode: str


class Engine:
    def __init__(self, a: argparse.Namespace):
        self.args = a
        self.pipe = VisionPipeline("NPU" if a.device == "best" else a.device, a.precision)   # "best": NPU → GPU → CPU for each model
        self.lock = threading.Lock()
        self.sched = MotionAwareScheduler()
        self.lat, self.e2e = LatencyStats(), LatencyStats()
        self.blink = BlinkDetector(long_ms=a.blink_ms)
        self.fx, self.fy = OneEuro(1.2, 0.03), OneEuro(1.2, 0.03)
        self.clients: Set[asyncio.Queue] = set()
        self.loop: Optional[asyncio.AbstractEventLoop] = None
        self.running = True
        self.paused = False
        self.fps = 0.0
        self.cpu = 0.0
        self.voice = None
        self.muted = False
        self.voice_status = "off"
        self.prev_lm = None
        self.prev_act: Dict[str, float] = {}

    # ---------------------------------------------------------------- broadcast (thread → asyncio)
    def broadcast(self, msg: Dict) -> None:
        if not self.loop or not self.clients:
            return
        data = json.dumps(msg, separators=(",", ":"))

        def put() -> None:
            for q in list(self.clients):
                if q.full():
                    try:
                        q.get_nowait()          # drop the oldest: always deliver the freshest intent
                    except asyncio.QueueEmpty:
                        pass
                q.put_nowait(data)
        self.loop.call_soon_threadsafe(put)

    # ---------------------------------------------------------------- capture + inference thread
    def open_source(self):
        src = self.args.source
        if src and Path(src).suffix.lower() in (".jpg", ".jpeg", ".png"):
            frames = synthetic_motion(cv2.imread(src), 600)
            state = {"i": 0}

            class Fake:
                def read(self_inner):
                    f = frames[state["i"] % len(frames)]
                    state["i"] += 1
                    return True, f

                def release(self_inner):
                    pass
            return Fake(), True
        if src:
            return cv2.VideoCapture(src), True
        api = cv2.CAP_DSHOW if platform.system() == "Windows" else cv2.CAP_ANY
        cap = cv2.VideoCapture(self.args.camera, api)
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
        cap.set(cv2.CAP_PROP_FPS, 30)
        return cap, False

    def run(self) -> None:
        # The camera is opened on the main thread (some camera drivers require it).
        cap, paced = self.cap if getattr(self, "cap", None) else self.open_source()
        proc = psutil.Process()
        proc.cpu_percent(None)
        n, t_fps, t_cpu = 0, time.perf_counter(), time.perf_counter()
        next_t = time.perf_counter()
        while self.running:
            if paced:                                   # files play at 30 FPS like a camera
                next_t += 1 / 30
                time.sleep(max(0.0, next_t - time.perf_counter()))
            ok, frame = cap.read()
            if not ok:
                if paced and self.args.source:
                    cap.release()
                    cap, _ = self.open_source()
                    continue
                time.sleep(0.05)
                continue
            t_cap = time.perf_counter()
            if self.paused or not self.sched.should_infer(t_cap):
                continue
            with self.lock:
                r = self.pipe.process(frame)
            now = time.perf_counter()
            self.lat.push(r["lat_ms"])
            self.e2e.push((now - t_cap) * 1000)
            n += 1
            if now - t_fps >= 1:
                self.fps, n, t_fps = n / (now - t_fps), 0, now
            if now - t_cpu >= 1:
                self.cpu, t_cpu = proc.cpu_percent(None) / psutil.cpu_count(), now
            msg = {"type": "frame", "t": round(now * 1000), "face": r["face"], "lat_ms": round(r["lat_ms"], 2),
                   "e2e_ms": round((now - t_cap) * 1000, 2), "dev": self.pipe.active_device, "rate_hz": self.sched.rate,
                   "per_min": round(self.sched.per_min, 1), "fps": round(self.fps, 1), "cpu": round(self.cpu, 1)}
            onset = False
            if r["face"]:
                lm, sig = r["lm"], r["signals"]
                v = motion(self.prev_lm, lm)
                self.prev_lm = lm
                for k in ACTION_KEYS:
                    if sig.get(k, 0) - self.prev_act.get(k, 0) > 0.15:
                        onset = True
                    self.prev_act[k] = sig.get(k, 0)
                self.sched.observe(v, onset, self.e2e.p(0.95), now)
                # Standalone default intent (head steer + EAR long blink) for simple clients.
                e = (ear(lm[L_EYE]) + ear(lm[R_EYE])) / 2
                sx = float(np.clip(-self.fx(sig["headYaw"], now) / 20.0, -1, 1))
                sy = float(np.clip(self.fy(sig["headPitch"], now) / 15.0, -1, 1))
                msg.update(signals=sig, landmarks=r["landmarks"], steer=[round(sx, 3), round(sy, 3)], action=self.blink.update(e, now))
            else:
                self.prev_lm = None
                self.sched.observe(0.0, False, self.e2e.p(0.95), now)
            self.broadcast(msg)
        cap.release()

    def control(self, m: Dict) -> None:
        """Live messages from the game: "mute" while the narrator speaks, "min_hz" while the player steers."""
        if m.get("type") == "mute":
            self.muted = bool(m.get("on"))
            if self.voice:
                self.voice.muted = self.muted
        elif m.get("type") == "min_hz" and isinstance(m.get("hz"), (int, float)):
            self.sched.min_hz = int(max(5, min(30, m["hz"])))

    def status(self) -> Dict:
        return {"type": "status", "devices": self.pipe.available, "device": self.pipe.active_device, "models": self.pipe.devices,
                "precision": self.pipe.precision, "fps": round(self.fps, 1), "lat_p50": round(self.lat.p(0.5), 2), "lat_p95": round(self.lat.p(0.95), 2),
                "e2e_p95": round(self.e2e.p(0.95), 2), "rate_hz": self.sched.rate, "per_min": round(self.sched.per_min, 1),
                "cpu": round(self.cpu, 1), "adaptive": self.sched.adaptive, "voice": self.voice is not None, "voice_status": self.voice_status,
                "notes": self.pipe.notes, "openvino": ov.get_version(), "cpu_name": platform.processor(), "detector_runs": self.pipe.det_runs}

    def start_voice(self) -> None:
        model = MODELS / f"whisper-{self.args.whisper}-ov"
        if not model.exists():
            self.voice_status = f"missing model {model.name} (python download_models.py --whisper {self.args.whisper})"
            print("voice:", self.voice_status)
            return
        try:
            from speech import VoiceCommands
            vdev = "GPU" if any(d.startswith("GPU") for d in self.pipe.available) else "CPU"
            self.voice = VoiceCommands(model, vdev, lambda cmd, text, conf, ms: self.broadcast({"type": "voice", "cmd": cmd, "text": text, "conf": round(conf, 2), "ms": round(ms)}), self.args.lang)
            self.voice.muted = self.muted
            self.voice.start()
            self.voice_status = f"Whisper-{self.args.whisper} on {vdev}"
        except Exception as e:
            self.voice_status = f"unavailable: {e}"
            print("voice:", self.voice_status)


def build_app(engine: Engine, origins: List[str]) -> FastAPI:
    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        engine.loop = asyncio.get_running_loop()
        threading.Thread(target=engine.run, daemon=True).start()
        if engine.args.voice:
            engine.start_voice()
        yield
        engine.running = False

    app = FastAPI(title="PANKH Edge Engine", version="1.0.0", lifespan=lifespan)
    allowed = lambda o: origin_allowed(o, origins)  # noqa: E731
    app.add_middleware(CORSMiddleware, allow_origin_regex=origin_regex(origins), allow_methods=["GET", "POST"], allow_headers=["Content-Type"])

    @app.middleware("http")
    async def private_network(request: Request, call_next):
        # Chrome Private Network Access: allow the hosted HTTPS game to reach this localhost engine.
        resp = await call_next(request)
        if allowed(request.headers.get("origin", "")):
            resp.headers["Access-Control-Allow-Private-Network"] = "true"
        return resp

    @app.websocket("/intents")
    async def intents(ws: WebSocket) -> None:
        origin = ws.headers.get("origin", "")
        if origin and not allowed(origin):               # browsers always send Origin; reject foreign sites
            await ws.close(code=4403)
            return
        await ws.accept()
        q: asyncio.Queue = asyncio.Queue(maxsize=4)
        engine.clients.add(q)
        await ws.send_text(json.dumps(engine.status()))

        async def listen() -> None:
            while True:
                try:
                    m = json.loads(await ws.receive_text())
                except ValueError:
                    continue
                if isinstance(m, dict):
                    engine.control(m)

        async def stream() -> None:
            while True:
                await ws.send_text(await q.get())
        tasks = [asyncio.create_task(listen()), asyncio.create_task(stream())]
        try:
            await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        finally:
            for t in tasks:
                t.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            engine.clients.discard(q)
            if not engine.clients:                       # nobody left to switch the microphone back on
                engine.control({"type": "mute", "on": False})
                engine.control({"type": "min_hz", "hz": 10})

    @app.get("/status")
    def status() -> Dict:
        return engine.status()

    @app.post("/device")
    def device(body: DeviceIn) -> Dict:
        d = body.device.upper()
        if d not in ("CPU", "GPU", "NPU", "AUTO"):
            raise HTTPException(400, "device must be CPU, GPU, NPU or AUTO")
        if d != "AUTO" and not any(a.startswith(d) for a in engine.pipe.available):
            raise HTTPException(400, f"{d} not available on this PC ({engine.pipe.available})")
        with engine.lock:
            engine.pipe.compile(d)
        return engine.status()

    @app.post("/scheduler")
    def scheduler(body: SchedIn) -> Dict:
        engine.sched.adaptive = body.mode != "fixed"
        return engine.status()

    @app.post("/calibrate")
    def calibrate() -> Dict:
        engine.blink = BlinkDetector(long_ms=engine.args.blink_ms)
        engine.fx, engine.fy = OneEuro(1.2, 0.03), OneEuro(1.2, 0.03)
        return {"ok": True, "note": "baselines reset; keep a relaxed face for ~3 s"}

    @app.get("/bench")
    async def bench(frames: int = 300) -> Dict:
        frames = max(30, min(frames, 1000))
        engine.paused = True                            # don't let live inference skew the numbers
        try:
            rows = await asyncio.get_running_loop().run_in_executor(None, lambda: run_bench(frames, engine.args.source))
        finally:
            engine.paused = False
        return {"rows": rows}

    return app


def main() -> None:
    ap = argparse.ArgumentParser(description="PANKH Edge Engine (OpenVINO)")
    ap.add_argument("--device", default="best", help="best | NPU | GPU | CPU | AUTO")
    ap.add_argument("--precision", default="FP16", choices=["FP16", "FP32", "INT8"])
    ap.add_argument("--camera", type=int, default=0)
    ap.add_argument("--source", help="video/image file instead of the webcam")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--allow-origin", action="append", default=[], help="extra allowed web origin, e.g. https://pankh-m6b3.onrender.com")
    ap.add_argument("--voice", action="store_true", help="enable offline Whisper voice commands")
    ap.add_argument("--whisper", default="base", choices=["tiny", "base", "small"])
    ap.add_argument("--lang", default="<|en|>", help="Whisper language token")
    ap.add_argument("--blink-ms", type=float, default=400)
    a = ap.parse_args()
    origins = DEFAULT_ORIGINS + [o.strip() for o in os.getenv("PANKH_ORIGINS", "").split(",") if o.strip()] + a.allow_origin
    engine = Engine(a)
    engine.cap = engine.open_source()
    print(f"PANKH Edge Engine · OpenVINO {ov.get_version()} · devices {engine.pipe.available} · using {engine.pipe.devices}")
    for note in engine.pipe.notes:
        print("note:", note)
    print(f"allowed origins: this PC (any port), {', '.join(origins)}")
    uvicorn.run(build_app(engine, origins), host="127.0.0.1", port=a.port, log_level="warning")


if __name__ == "__main__":
    main()
