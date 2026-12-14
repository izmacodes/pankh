/**
 * Dynamic difficulty: exponentially-weighted success rate r; every 5 s
 * d ← clamp(d + η(r − p*), 0, 1), p* = 0.70. d maps to speed, gaps, density and magnet radius.
 */
export interface DDAParams { speed: number; gap: number; magnet: number; density: number; }

export class DDA {
  d: number;
  r: number;
  locked = false;
  private last = 0;
  history: { t: number; d: number; r: number }[] = [];

  constructor(public target = 0.7, public eta = 0.15, public alpha = 0.1, d0 = 0.35, public periodMs = 5000) {
    this.d = d0; this.r = target;
  }

  record(success: boolean) { this.r = (1 - this.alpha) * this.r + this.alpha * (success ? 1 : 0); }

  tick(nowMs: number): boolean {
    if (nowMs - this.last < this.periodMs) return false;
    this.last = nowMs;
    if (!this.locked) this.d = Math.min(1, Math.max(0, this.d + this.eta * (this.r - this.target)));
    this.history.push({ t: nowMs, d: this.d, r: this.r });
    if (this.history.length > 200) this.history.shift();
    return true;
  }

  params(): DDAParams {
    const d = this.d;
    return { speed: 6 + 8 * d, gap: 3.2 - 1.6 * d, magnet: 2.5 - 1.5 * d, density: 0.6 + 0.8 * d };
  }

  /** 0..1, shown to the player as the "assist" meter (more assist = easier). */
  get assist() { return 1 - this.d; }
}
