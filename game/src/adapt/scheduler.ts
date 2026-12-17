/**
 * Motion-aware inference scheduler (same policy as engine/scheduler.py).
 * Smoothed landmark velocity v (face-size-normalised units / frame) → inference rate:
 *   v < v1 → 10 Hz · v1..v2 → 20 Hz · > v2 → 30 Hz; jump to 30 Hz on any action-signal onset.
 * Guard: if p95 end-to-end latency exceeds the budget, raise the floor rate.
 */
export class MotionAwareScheduler {
  v = 0;
  floorHz = 10;
  /** Never slower than this: 10 Hz in menus, 20 Hz while the player is steering, so the first movement is seen quickly. */
  minHz = 10;
  rateHz = 30;
  boostUntil = 0;
  adaptive = true;
  inferences = 0;
  private lastInfer = -Infinity;
  private winStart = 0;
  private winCount = 0;
  perMinute = 0;

  constructor(public v1 = 0.004, public v2 = 0.012, public budgetMs = 100, public alpha = 0.3) {}

  observe(velocity: number, actionOnset: boolean, p95LatencyMs: number, nowMs: number) {
    this.v = this.alpha * velocity + (1 - this.alpha) * this.v;
    if (actionOnset) this.boostUntil = nowMs + 600;
    if (p95LatencyMs > this.budgetMs) this.floorHz = Math.min(30, this.floorHz + 5);
    else if (p95LatencyMs < this.budgetMs * 0.5 && this.floorHz > 10) this.floorHz -= 1;
    let hz = this.v < this.v1 ? 10 : this.v < this.v2 ? 20 : 30;
    if (nowMs < this.boostUntil) hz = 30;
    this.rateHz = this.adaptive ? Math.max(hz, this.floorHz, this.minHz) : 30;
  }

  /** Should we run inference on a frame that arrived at nowMs? */
  shouldInfer(nowMs: number): boolean {
    if (nowMs - this.lastInfer >= 1000 / this.rateHz - 2) {
      this.lastInfer = nowMs;
      this.inferences++;
      this.winCount++;
      if (nowMs - this.winStart >= 10000) {
        this.perMinute = (this.winCount * 60000) / (nowMs - this.winStart);
        this.winStart = nowMs; this.winCount = 0;
      }
      return true;
    }
    return false;
  }
}

/** Rolling latency stats (p50/p95). */
export class LatencyStats {
  private buf: number[] = [];
  constructor(public n = 120) {}
  push(ms: number) { this.buf.push(ms); if (this.buf.length > this.n) this.buf.shift(); }
  p(q: number) {
    if (!this.buf.length) return 0;
    const s = [...this.buf].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))];
  }
  get values() { return this.buf; }
}
