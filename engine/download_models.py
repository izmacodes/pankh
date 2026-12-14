"""
Prepare Edge Engine models (run once, online):
  1. MediaPipe Face Landmarker bundle (Apache-2.0) → face_detector / face_landmarks_detector /
     face_blendshapes .tflite, converted to OpenVINO IR (FP16-compressed weights).
  2. Optional: Whisper (openai/whisper-base) → OpenVINO IR via optimum-cli, for offline voice.
Usage:  python download_models.py [--whisper base|tiny]
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

import openvino as ov

HERE = Path(__file__).resolve().parent
MODELS = HERE / "models"
TASK_LOCAL = HERE.parent / "game" / "public" / "models" / "face_landmarker.task"
TASK_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"


def face_models() -> None:
    MODELS.mkdir(exist_ok=True)
    task = MODELS / "face_landmarker.task"
    if not task.exists():
        if TASK_LOCAL.exists():
            shutil.copy(TASK_LOCAL, task)
        else:
            print("downloading", TASK_URL)
            urllib.request.urlretrieve(TASK_URL, task)
    with zipfile.ZipFile(task) as z:
        for n in ("face_detector.tflite", "face_landmarks_detector.tflite", "face_blendshapes.tflite"):
            (MODELS / n).write_bytes(z.read(n))
    for n in ("face_detector", "face_landmarks_detector", "face_blendshapes"):
        m = ov.convert_model(str(MODELS / f"{n}.tflite"))
        ov.save_model(m, str(MODELS / f"{n}_fp16.xml"), compress_to_fp16=True)
        ov.save_model(m, str(MODELS / f"{n}_fp32.xml"), compress_to_fp16=False)
        print("✓", n, "→ OpenVINO IR (FP16, FP32)")


def whisper(size: str) -> None:
    out = MODELS / f"whisper-{size}-ov"
    if out.exists():
        print("✓ whisper already exported:", out)
        return
    cmd = ["optimum-cli", "export", "openvino", "--model", f"openai/whisper-{size}", "--weight-format", "int8", str(out)]
    print("running:", " ".join(cmd))
    try:
        subprocess.run(cmd, check=True)
    except (OSError, subprocess.CalledProcessError) as e:
        print("Whisper export failed — install with: pip install \"optimum[openvino]\"  (", e, ")", file=sys.stderr)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--whisper", choices=["tiny", "base", "small"], help="also export Whisper for offline voice")
    a = ap.parse_args()
    face_models()
    if a.whisper:
        whisper(a.whisper)
