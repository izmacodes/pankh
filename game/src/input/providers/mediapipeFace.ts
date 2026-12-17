/**
 * In-browser perception (hosted fallback): MediaPipe Face Landmarker (WASM + WebGL).
 * The camera never leaves the page. Uses the same motion-aware scheduler as the Edge Engine.
 */
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { blendshapesToSignals, matrixToEuler } from "../../adapt/signals";
import { LatencyStats, MotionAwareScheduler } from "../../adapt/scheduler";
import type { EngineStats, SignalSource, SourceFrame } from "./signalSource";

const BASE = import.meta.env.BASE_URL;
const CDN_WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";
const CDN_MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
/** Landmarks drawn in the privacy "dot face": face outline, brows, eyes, irises, nose and lips. */
export const PREVIEW_IDX = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
  70, 63, 105, 66, 107, 55, 65, 52, 53, 46, 300, 293, 334, 296, 336, 285, 295, 282, 283, 276,
  33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466,
  468, 473, 1, 2, 98, 327, 168, 6, 197, 195, 5, 4,
  61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185, 78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191,
];
const MOTION_IDX = [1, 33, 263, 61, 291, 152, 10];
const ACTION_KEYS = ["blinkL", "blinkR", "jawOpen", "browUp", "cheekPuff", "smileL", "smileR"] as const;


let shared: Promise<{ lm: FaceLandmarker; delegate: string }> | null = null;

/** Load the face model once, in the background (no camera needed) — makes "Start camera" instant. */
export function preloadFaceModel() {
  if (shared) return shared;
  shared = (async () => {
    const wasmLocal = `${BASE}mediapipe/wasm`, modelLocal = `${BASE}models/face_landmarker.task`;
    const files = await FilesetResolver.forVisionTasks(wasmLocal).catch(() => FilesetResolver.forVisionTasks(CDN_WASM));
    const opts = (delegate: "GPU" | "CPU", model: string) => ({
      baseOptions: { modelAssetPath: model, delegate },
      runningMode: "VIDEO" as const, numFaces: 1,
      outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
    });
    for (const model of [modelLocal, CDN_MODEL]) {
      try { return { lm: await FaceLandmarker.createFromOptions(files, opts("GPU", model)), delegate: "GPU" }; } catch { /* next */ }
      try { return { lm: await FaceLandmarker.createFromOptions(files, opts("CPU", model)), delegate: "CPU" }; } catch { /* next */ }
    }
    throw new Error("face model failed to load");
  })();
  shared.catch(() => { shared = null; });
  return shared;
}

export class MediaPipeFaceSource implements SignalSource {
  name = "browser-mediapipe";
  video = document.createElement("video");
  private lm?: FaceLandmarker;
  private stream?: MediaStream;
  private cb: (f: SourceFrame) => void = () => {};
  private running = false;
  private sched = new MotionAwareScheduler();
  private lat = new LatencyStats();
  private prevPts: number[] | null = null;
  private prevAct: Record<string, number> = {};
  private fpsCount = 0; private fpsT = 0; private fps = 0;
  private delegate = "GPU";

  async start() {
    this.video.playsInline = true; this.video.muted = true;
    // Camera and model start in parallel; the model is usually already preloaded.
    const [stream, model] = await Promise.all([
      navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false }),
      preloadFaceModel(),
    ]);
    this.stream = stream;
    this.video.srcObject = stream;
    await this.video.play();
    this.lm = model.lm; this.delegate = model.delegate;
    this.running = true;
    this.loop();
  }

  private loop = () => {
    if (!this.running) return;
    const v = this.video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => void };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => { this.step(); this.loop(); });
    else requestAnimationFrame(() => { this.step(); this.loop(); });
  };

  private step() {
    if (!this.lm || this.video.readyState < 2) return;
    const now = performance.now();
    if (!this.sched.shouldInfer(now)) return;
    const t0 = performance.now();
    const res = this.lm.detectForVideo(this.video, now);
    const lat = performance.now() - t0;
    this.lat.push(lat);
    this.fpsCount++;
    if (now - this.fpsT > 1000) { this.fps = (this.fpsCount * 1000) / (now - this.fpsT); this.fpsCount = 0; this.fpsT = now; }

    const face = !!res.faceLandmarks?.length;
    if (!face) { this.prevPts = null; this.sched.observe(0, false, this.lat.p(0.95), now); this.cb({ t: now, signals: {}, face: false, latMs: lat }); return; }
    const pts = res.faceLandmarks[0];
    const bs: Record<string, number> = {};
    res.faceBlendshapes?.[0]?.categories.forEach((c) => (bs[c.categoryName] = c.score));
    const signals = blendshapesToSignals(bs);
    const mtx = res.facialTransformationMatrixes?.[0]?.data;
    if (mtx) { const e = matrixToEuler(mtx); signals.headYaw = e.yaw; signals.headPitch = e.pitch; signals.headRoll = e.roll; }

    // Motion estimate for the scheduler: mean key-point displacement / face width.
    const faceW = Math.hypot(pts[234].x - pts[454].x, pts[234].y - pts[454].y) || 0.2;
    const cur = MOTION_IDX.flatMap((i) => [pts[i].x, pts[i].y]);
    let vel = 0;
    if (this.prevPts) { for (let i = 0; i < cur.length; i += 2) vel += Math.hypot(cur[i] - this.prevPts[i], cur[i + 1] - this.prevPts[i + 1]); vel /= MOTION_IDX.length * faceW; }
    this.prevPts = cur;
    let onset = false;
    for (const k of ACTION_KEYS) { const val = signals[k] ?? 0; if (val - (this.prevAct[k] ?? 0) > 0.15) onset = true; this.prevAct[k] = val; }
    this.sched.observe(vel, onset, this.lat.p(0.95), now);

    const landmarks = PREVIEW_IDX.flatMap((i) => [pts[i].x, pts[i].y]);
    this.cb({ t: now, signals, face: true, landmarks, latMs: lat });
  }

  stop() {
    this.running = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.lm = undefined;   // the shared model stays loaded for next time
  }
  onFrame(cb: (f: SourceFrame) => void) { this.cb = cb; }
  setAdaptive(on: boolean) { this.sched.adaptive = on; }
  setMinHz(hz: number) { this.sched.minHz = hz; }
  stats(): EngineStats {
    return {
      source: "browser", label: "Browser AI · MediaPipe", device: `WASM/${this.delegate}`,
      latP50: this.lat.p(0.5), latP95: this.lat.p(0.95), rateHz: this.sched.rateHz,
      perMin: this.sched.perMinute, fps: this.fps, adaptive: this.sched.adaptive,
    };
  }
  get latencies() { return this.lat.values; }
}
