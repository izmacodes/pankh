/**
 * PANKH Edge Engine client — the Intel showcase path. The local Python engine runs face
 * perception with OpenVINO on the Core Ultra NPU (or GPU/CPU) and streams numeric signals
 * over ws://127.0.0.1:8765/intents. No camera frames ever reach the browser or the cloud.
 */
import type { SignalFrame } from "../../adapt/signals";
import type { EngineStats, SignalSource, SourceFrame } from "./signalSource";

export interface EdgeStatus {
  devices: string[]; device: string; precision: string; fps: number;
  lat_p50: number; lat_p95: number; e2e_p95?: number; rate_hz: number; per_min: number;
  cpu: number; adaptive: boolean; models: Record<string, string>; voice: boolean;
  openvino?: string; notes?: string[]; cpu_name?: string;
}
export interface BenchRow { device: string; precision: string; p50_ms: number; p95_ms: number; fps: number; cpu_pct: number; frames: number; }
export interface VoiceEvent { cmd: string; text: string; conf: number; }

export class EdgeEngineSource implements SignalSource {
  name = "edge-engine";
  private ws?: WebSocket;
  private cb: (f: SourceFrame) => void = () => {};
  private voiceCb: (v: VoiceEvent) => void = () => {};
  private statusCb: (connected: boolean) => void = () => {};
  private last: Partial<EdgeStatus> = {};
  private lastFrame: { dev?: string; lat?: number; e2e?: number; rate?: number; perMin?: number; fps?: number; cpu?: number } = {};
  connected = false;
  private closedByUser = false;
  private retry = 0;

  constructor(public baseUrl = "http://127.0.0.1:8765") {}

  get hasVoice() { return !!this.last.voice; }
  get notes() { return this.last.notes ?? []; }
  get wsUrl() { return this.baseUrl.replace(/^http/, "ws") + "/intents"; }

  /** Resolves once connected; rejects if the engine is not running. */
  start(): Promise<void> {
    this.closedByUser = false;
    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const to = setTimeout(() => { if (!settled) { settled = true; ws.close(); reject(new Error("Edge Engine not reachable")); } }, 2500);
      ws.onopen = () => { this.connected = true; this.retry = 0; this.statusCb(true); if (!settled) { settled = true; clearTimeout(to); resolve(); } this.send({ type: "min_hz", hz: this.minHz }); this.send({ type: "mute", on: this.muted }); this.refreshStatus(); };
      ws.onerror = () => { if (!settled) { settled = true; clearTimeout(to); reject(new Error("Edge Engine not reachable")); } };
      ws.onclose = () => {
        const was = this.connected;
        this.connected = false;
        if (was) this.statusCb(false);
        if (!this.closedByUser && was) setTimeout(() => this.start().catch(() => {}), Math.min(5000, 500 * 2 ** this.retry++));
      };
      ws.onmessage = (ev) => this.handle(ev.data);
    });
  }

  private handle(data: string) {
    let m: any;
    try { m = JSON.parse(data); } catch { return; }
    if (m.type === "voice") { this.voiceCb({ cmd: m.cmd, text: m.text, conf: m.conf }); return; }
    if (m.type === "status") { this.last = m; return; }
    if (m.type !== "frame") return;
    this.lastFrame = { dev: m.dev, lat: m.lat_ms, e2e: m.e2e_ms, rate: m.rate_hz, perMin: m.per_min, fps: m.fps, cpu: m.cpu };
    this.cb({ t: performance.now(), signals: (m.signals ?? {}) as SignalFrame, face: !!m.face, landmarks: m.landmarks, latMs: m.lat_ms ?? 0 });
  }

  stop() { this.closedByUser = true; this.ws?.close(); this.connected = false; }
  onFrame(cb: (f: SourceFrame) => void) { this.cb = cb; }
  onVoice(cb: (v: VoiceEvent) => void) { this.voiceCb = cb; }
  onStatus(cb: (connected: boolean) => void) { this.statusCb = cb; }

  async refreshStatus(): Promise<Partial<EdgeStatus>> {
    try { this.last = await (await fetch(`${this.baseUrl}/status`)).json(); } catch { /* engine offline */ }
    return this.last;
  }
  async setDevice(device: string) {
    const r = await fetch(`${this.baseUrl}/device`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ device }) });
    if (!r.ok) throw new Error((await r.json()).detail ?? "device switch failed");
    return this.refreshStatus();
  }
  setAdaptive(on: boolean) {
    fetch(`${this.baseUrl}/scheduler`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: on ? "adaptive" : "fixed" }) }).catch(() => {});
    this.last.adaptive = on;
  }
  /** Small live messages to the engine; older engines ignore them. */
  private send(m: object) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  private minHz = 10; private muted = false;
  setMinHz(hz: number) { if (hz === this.minHz) return; this.minHz = hz; this.send({ type: "min_hz", hz }); }
  /** The engine's own microphone must not listen while the game speaks. */
  setMuted(on: boolean) { if (on === this.muted) return; this.muted = on; this.send({ type: "mute", on }); }
  async bench(): Promise<BenchRow[]> {
    const r = await fetch(`${this.baseUrl}/bench?frames=300`);
    if (!r.ok) throw new Error("benchmark failed");
    return (await r.json()).rows;
  }

  stats(): EngineStats {
    const f = this.lastFrame, s = this.last;
    return {
      source: "edge", label: "Edge Engine · OpenVINO", device: f.dev ?? s.device ?? "?",
      latP50: s.lat_p50 ?? f.lat ?? 0, latP95: s.lat_p95 ?? f.lat ?? 0, e2eP95: s.e2e_p95 ?? f.e2e,
      rateHz: f.rate ?? s.rate_hz ?? 0, perMin: f.perMin ?? s.per_min ?? 0, fps: f.fps ?? s.fps ?? 0,
      cpu: f.cpu ?? s.cpu, adaptive: s.adaptive ?? true, precision: s.precision, devices: s.devices,
    };
  }

  static async probe(baseUrl = "http://127.0.0.1:8765"): Promise<boolean> {
    try {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), 1200);
      const r = await fetch(`${baseUrl}/status`, { signal: c.signal });
      clearTimeout(t);
      return r.ok;
    } catch { return false; }
  }
}
