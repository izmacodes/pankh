"""
INT8 post-training quantisation of the face-landmark model with NNCF.
Calibration data = real face crops taken from bench/clip.mp4 (or --source / webcam).
Then compare: python bench.py  (rows FP16 vs INT8) and check landmark agreement printed below.
  pip install nncf
  python quantize.py --source ../bench/clip.mp4
"""
from __future__ import annotations

import argparse

import cv2
import numpy as np
import openvino as ov

from bench import load_frames
from vision import MODELS, VisionPipeline, model_path


def crops(frames, n=300):
    pipe = VisionPipeline("CPU")
    out = []
    for f in frames:
        r = pipe.process(f)
        if r["face"] and pipe.roi:
            cx, cy, size, angle = pipe.roi
            M = cv2.getRotationMatrix2D((cx, cy), angle, 256.0 / size)
            M[0, 2] += 128 - cx
            M[1, 2] += 128 - cy
            rgb = cv2.cvtColor(f, cv2.COLOR_BGR2RGB)
            out.append((cv2.warpAffine(rgb, M, (256, 256)).astype(np.float32) / 255.0)[None])
        if len(out) >= n:
            break
    return out


def main() -> None:
    import nncf
    ap = argparse.ArgumentParser()
    ap.add_argument("--source")
    ap.add_argument("--samples", type=int, default=300)
    a = ap.parse_args()
    frames, src = load_frames(max(a.samples, 300), a.source)
    data = crops(frames, a.samples)
    if len(data) < 20:
        raise SystemExit(f"only {len(data)} face crops found in {src}; record a clip with a visible face")
    core = ov.Core()
    model = core.read_model(str(model_path("lmk", "FP32")))
    model.reshape({model.inputs[0].get_any_name(): [1, 256, 256, 3]})
    q = nncf.quantize(model, nncf.Dataset(data), subset_size=len(data))
    out = MODELS / "face_landmarks_detector_int8.xml"
    ov.save_model(q, str(out))
    print("saved", out)
    # Agreement INT8 vs FP32 (mean landmark distance in crop pixels).
    f32, i8 = core.compile_model(model, "CPU"), core.compile_model(q, "CPU")
    d = [float(np.mean(np.linalg.norm((f32(x)[0].reshape(-1, 3) - i8(x)[0].reshape(-1, 3))[:, :2], axis=1))) for x in data[:50]]
    print(f"landmark agreement INT8 vs FP32: mean {np.mean(d):.2f} px, p95 {np.percentile(d, 95):.2f} px (256-px crop)")


if __name__ == "__main__":
    main()
