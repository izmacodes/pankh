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
    const lo = percentile(s, 0.05), hi = percentile(s, 0.95), med = percentile(s, 0.5);
    // Only widen/shrink gently so a calm minute doesn't destroy the learned range.
    const blend = 0.35;
    this.state.centre = this.state.centre * (1 - blend) + med * blend;
    if (hi - med > this.minSpan) this.state.hi = this.state.hi * (1 - blend) + hi * blend;
    if (med - lo > this.minSpan) this.state.lo = this.state.lo * (1 - blend) + lo * blend;
    // Sitting still for a while must not make steering over-sensitive.
    this.state.hi = Math.max(this.state.hi, this.state.centre + this.minHalfSpan);
    this.state.lo = Math.min(this.state.lo, this.state.centre - this.minHalfSpan);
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
