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
const PREVIEW_IDX = [1, 4, 10, 33, 133, 159, 145, 263, 362, 386, 374, 61, 291, 13, 14, 105, 334, 70, 300, 152, 234, 454, 468, 473, 50, 280, 0, 17];
const MOTION_IDX = [1, 33, 263, 61, 291, 152, 10];
const ACTION_KEYS = ["blinkL", "blinkR", "jawOpen", "browUp", "cheekPuff", "smileL", "smileR"] as const;

async function exists(url: string) {
  try { const r = await fetch(url, { method: "HEAD" }); return r.ok; } catch { return false; }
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
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });
    this.video.srcObject = this.stream;
    await this.video.play();
    const wasm = (await exists(`${BASE}mediapipe/wasm/vision_wasm_internal.wasm`)) ? `${BASE}mediapipe/wasm` : CDN_WASM;
    const model = (await exists(`${BASE}models/face_landmarker.task`)) ? `${BASE}models/face_landmarker.task` : CDN_MODEL;
    const files = await FilesetResolver.forVisionTasks(wasm);
    const opts = (delegate: "GPU" | "CPU") => ({
      baseOptions: { modelAssetPath: model, delegate },
      runningMode: "VIDEO" as const, numFaces: 1,
      outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
    });
    try { this.lm = await FaceLandmarker.createFromOptions(files, opts("GPU")); }
    catch { this.delegate = "CPU"; this.lm = await FaceLandmarker.createFromOptions(files, opts("CPU")); }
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
    this.lm?.close();
    this.lm = undefined;
  }
  onFrame(cb: (f: SourceFrame) => void) { this.cb = cb; }
  setAdaptive(on: boolean) { this.sched.adaptive = on; }
  stats(): EngineStats {
    return {
      source: "browser", label: "Browser AI · MediaPipe", device: `WASM/${this.delegate}`,
      latP50: this.lat.p(0.5), latP95: this.lat.p(0.95), rateHz: this.sched.rateHz,
      perMin: this.sched.perMinute, fps: this.fps, adaptive: this.sched.adaptive,
    };
  }
  get latencies() { return this.lat.values; }
}
