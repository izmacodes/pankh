/**
 * Deliberate-action detector over a 0..1 "activation" score (eye closure, mouth open, brow raise…).
 * Personal baseline μ,σ of the resting value; active if value > μ + kσ (and above a floor).
 * Fires once, the moment it has been active for holdMs (no need to let go first); refractory period
 * afterwards. Natural blinks (~100–250 ms) are shorter than the default 400 ms hold, so they are ignored.
 * Also reports `held` for continuous use and `longHold` (≥ pauseMs) used as the universal pause.
 */
export interface HoldEvent { fired: boolean; active: boolean; longHold: boolean; }

export class HoldDetector {
  private base: number[] = [];
  private activeSince: number | null = null;
  private coolUntil = 0;
  private longFired = false;
  private firedThis = false;
  private lastT = -Infinity;
  /** True once the signal was seen at rest: a face that starts (or comes back) mid-movement never fires. */
  private armed = false;
  mu = 0; sd = 0.05;

  constructor(
    public holdMs = 400,
    public k = 3,
    public baselineN = 90,
    public refractoryMs = 500,
    public pauseMs = 2000,
    public floor = 0.15,
    public threshold: number | null = null,  // explicit threshold (from Ability Discovery)
  ) {}

  setBaseline(mu: number, sd: number) {
    this.mu = mu; this.sd = Math.max(sd, 1e-3);
    this.base = new Array(this.baselineN).fill(mu);
  }

  get ready() { return this.base.length >= this.baselineN || this.threshold !== null; }

  get thresholdValue() {
    return this.threshold ?? Math.max(this.mu + this.k * this.sd, this.mu + this.floor);
  }

  /** Forget the current hold (the face was out of view, or the controls changed). */
  reset() { this.activeSince = null; this.longFired = false; this.armed = false; }

  update(v: number, nowMs: number): HoldEvent {
    if (nowMs - this.lastT > 400 && this.lastT !== -Infinity) this.reset();      // frames are missing: not a hold
    this.lastT = nowMs;
    if (!this.ready) {
      this.base.push(v);
      if (this.base.length === this.baselineN) {
        this.mu = this.base.reduce((a, b) => a + b, 0) / this.base.length;
        this.sd = Math.sqrt(this.base.reduce((a, b) => a + (b - this.mu) ** 2, 0) / this.base.length) + 1e-6;
      }
      return { fired: false, active: false, longHold: false };
    }
    // Hysteresis: once active, stay active until the value falls well back toward rest.
    const thr = this.thresholdValue;
    const active = this.activeSince !== null ? v > this.mu + (thr - this.mu) * 0.6 : v > thr;
    let fired = false, longHold = false;
    if (!active) this.armed = true;
    if (active && !this.armed) return { fired: false, active: false, longHold: false };
    if (active) {
      if (this.activeSince === null) { this.activeSince = nowMs; this.firedThis = false; }
      const held = nowMs - this.activeSince;
      if (held >= this.holdMs && !this.firedThis && nowMs >= this.coolUntil) {
        fired = true; this.firedThis = true;
        this.coolUntil = nowMs + this.refractoryMs;
      }
      if (held >= this.pauseMs && !this.longFired) { longHold = true; this.longFired = true; }
    } else {
      this.activeSince = null;
      this.longFired = false;
    }
    return { fired, active, longHold };
  }

  /** Ms the signal has currently been held (0 if not active). */
  heldFor(nowMs: number) { return this.activeSince === null ? 0 : nowMs - this.activeSince; }
}

/** Eye Aspect Ratio (Soukupová & Čech 2016) from 6 eye landmarks p1..p6. */
export function ear(p: [number, number][]): number {
  const d = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  return (d(p[1], p[5]) + d(p[2], p[4])) / (2 * d(p[0], p[3]) + 1e-9);
}
