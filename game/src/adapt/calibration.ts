/**
 * Robust range-of-motion calibration. Tracks each player's own 5th/95th percentiles over a
 * sliding window and a running-median centre, then maps the raw value to steer ∈ [-1, 1]
 * with a dead-zone and gain curve: s = sign(u)·((|u|−d)/(1−d))^γ.
 * A player with only 15° of neck movement can still reach full steering.
 */
export function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export interface RomState { centre: number; lo: number; hi: number; }

export class RangeCalibrator {
  private buf: number[] = [];
  private head = 0;
  private lastFit = -Infinity;
  state: RomState;

  constructor(
    initial: RomState = { centre: 0, lo: -1, hi: 1 },
    public window = 900,          // ~30 s at 30 Hz
    public deadZone = 0.08,
    public gamma = 1.3,
    public refitMs = 2000,
    public minSpan = 1e-3,
    public adaptive = true,
    public minHalfSpan = 0,   // never shrink the range below this (e.g. 60% of what Discovery measured)
  ) { this.state = { ...initial }; }
  /** Per-direction floors (a player may turn 20° one way and 8° the other); 0 = use minHalfSpan. */
  minLo = 0; minHi = 0;
  /** Off in flight: there the middle comes from RestTracker, so a long turn never becomes "straight ahead". */
  trackCentre = true;

  push(x: number, nowMs = 0) {
    if (this.buf.length < this.window) this.buf.push(x);
    else { this.buf[this.head] = x; this.head = (this.head + 1) % this.window; }
    if (this.adaptive && nowMs - this.lastFit >= this.refitMs && this.buf.length >= 60) {
      this.lastFit = nowMs;
      this.fit();
    }
  }

  /** Re-estimate centre & range from the window (O(N log N), every refitMs). */
  fit() {
    const s = [...this.buf].sort((a, b) => a - b);
    const lo = percentile(s, 0.05), hi = percentile(s, 0.95), med = this.trackCentre ? percentile(s, 0.5) : this.state.centre;
    // Only widen/shrink gently so a calm minute doesn't destroy the learned range.
    const blend = 0.35;
    this.state.centre = this.state.centre * (1 - blend) + med * blend;
    if (hi - med > this.minSpan) this.state.hi = this.state.hi * (1 - blend) + hi * blend;
    if (med - lo > this.minSpan) this.state.lo = this.state.lo * (1 - blend) + lo * blend;
    // Sitting still for a while must not make steering over-sensitive.
    this.state.hi = Math.max(this.state.hi, this.state.centre + (this.minHi || this.minHalfSpan));
    this.state.lo = Math.min(this.state.lo, this.state.centre - (this.minLo || this.minHalfSpan));
  }

  /** Hard-set from a guided calibration (centre + both extremes). */
  setFromSamples(centre: number[], extremes: number[]) {
    const c = [...centre].sort((a, b) => a - b);
    const e = [...extremes].sort((a, b) => a - b);
    const mid = percentile(c, 0.5);
    this.state = { centre: mid, lo: Math.min(percentile(e, 0.05), mid - this.minSpan), hi: Math.max(percentile(e, 0.95), mid + this.minSpan) };
  }

  map(x: number): number {
    const { centre, lo, hi } = this.state;
    const span = x >= centre ? Math.max(this.minSpan, hi - centre) : Math.max(this.minSpan, centre - lo);
    let u = (x - centre) / span;
    u = Math.max(-1, Math.min(1, u));
    const a = Math.abs(u);
    if (a <= this.deadZone) return 0;
    const s = Math.pow((a - this.deadZone) / (1 - this.deadZone), this.gamma);
    return Math.sign(u) * Math.min(1, s);
  }

  get samples() { return this.buf.length; }
}

/**
 * Finds the player's resting position. It moves only while the signal is still AND near the middle
 * (half a second in a narrow band), slowly, and never far from what the warm-up measured. The first
 * still moment counts fully, because people rarely sit exactly as they did during the warm-up.
 */
export class RestTracker {
  private win: { t: number; v: number }[] = [];
  private settled = false; private lastT = 0;
  constructor(public centre: number, private reach: number, private still: number) { this.home = centre; }
  private home: number;
  push(v: number, nowMs: number): number {
    this.win.push({ t: nowMs, v });
    while (nowMs - this.win[0].t > 600) this.win.shift();
    const dt = Math.min(200, nowMs - this.lastT); this.lastT = nowMs;
    if (this.win.length < 5 || nowMs - this.win[0].t < 450) return this.centre;
    let lo = Infinity, hi = -Infinity, sum = 0;
    for (const x of this.win) { lo = Math.min(lo, x.v); hi = Math.max(hi, x.v); sum += x.v; }
    const m = sum / this.win.length;
    if (hi - lo > this.still || Math.abs(m - this.centre) > this.reach * (this.settled ? 0.18 : 0.45)) return this.centre;
    this.centre += (m - this.centre) * (this.settled ? 1 - Math.exp(-dt / 2500) : 1);
    this.centre = Math.max(this.home - this.reach * 0.5, Math.min(this.home + this.reach * 0.5, this.centre));
    this.settled = true;
    return this.centre;
  }
}
