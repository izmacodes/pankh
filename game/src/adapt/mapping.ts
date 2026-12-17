/**
 * Runs a ControlMapping (from Ability Discovery or manual setup) on live SignalFrames and
 * produces steering/action. Two-way axes keep learning the player's range online
 * (RangeCalibrator); actions use personal thresholds with hold-time (HoldDetector).
 */
import type { AxisBinding, AxisTune, ControlMapping } from "./abilityDiscovery";
import { RangeCalibrator, RestTracker } from "./calibration";
import { HoldDetector } from "./blink";
import { OneEuroFilter } from "./oneEuro";
import type { SignalFrame } from "./signals";

export interface MappedOutput {
  steer: [number, number];
  action: boolean;        // fired this frame (deliberate)
  actionHeld: boolean;    // currently active
  actionLevel: number;    // 0..1 activation, for UI meters
  pauseToggle: boolean;   // long hold (≥ 2 s) of the action signal
}

/** Applies the player's own "Fine-tune" choices to a −1…1 value. */
function tuned(v: number, t?: AxisTune): number {
  if (!t) return v;
  const a = Math.abs(v), dead = t.dead ?? 0;
  if (a <= dead) return 0;
  return Math.sign(v) * Math.min(1, ((a - dead) / (1 - dead)) * (t.gain ?? 1));
}

/** How much of the warm-up's movement an action needs, unless the player fine-tuned it. */
export const ACTION_LEVEL = 0.6;
/** Smallest part of the range that steers: eyes wander more than heads. */
const DEAD = (signal: string) => (signal === "gazeH" ? 0.28 : 0.2);

class AxisRuntime {
  cal?: RangeCalibrator;
  private rest?: RestTracker;
  private unit = 1;
  // Filters run on "share of this player's movement", so eyes (0..1) respond as fast as heads (degrees).
  filt = new OneEuroFilter(1.5, 1.2);
  constructor(public b: AxisBinding, private tune?: AxisTune) {
    if (b.kind === "bidir") {
      // Reach full steer slightly before the discovered extreme, separately for each direction.
      const lo = Math.max(1e-3, b.ampLo ?? b.amp), hi = Math.max(1e-3, b.ampHi ?? b.amp);
      this.cal = new RangeCalibrator({ centre: b.restMu, lo: b.restMu - lo * 0.9, hi: b.restMu + hi * 0.9 });
      this.cal.minLo = lo * 0.6; this.cal.minHi = hi * 0.6; this.cal.trackCentre = false;
      this.unit = Math.max(lo, hi);
      const noise = b.restSd ?? 0;
      this.cal.deadZone = Math.min(0.4, Math.max(DEAD(b.signal), (3 * noise) / Math.min(lo, hi)));
      this.rest = new RestTracker(b.restMu, Math.min(lo, hi), Math.max(0.3 * Math.min(lo, hi), 6 * noise));
    }
  }
  value(f: SignalFrame, nowMs: number): number {
    const b = this.b;
    if (b.kind === "bidir") {
      const now = f[b.signal] ?? b.restMu, raw = this.filt.filter(now / this.unit, nowMs / 1000) * this.unit, c = this.cal!;
      const was = c.state.centre, centre = this.rest!.push(now, nowMs);
      c.state = { centre, lo: c.state.lo + centre - was, hi: c.state.hi + centre - was };
      c.push(raw, nowMs);
      return tuned(b.sign * this.cal!.map(raw), this.tune);
    }
    if (b.kind === "pair") {
      const p = clamp01(((f[b.pos] ?? 0) - b.restPos) / Math.max(1e-3, b.ampPos * 0.8));
      const n = clamp01(((f[b.neg] ?? 0) - b.restNeg) / Math.max(1e-3, b.ampNeg * 0.8));
      return tuned(this.filt.filter(p - n, nowMs / 1000), this.tune);
    }
    // One-way: hold to climb, relax to glide down gently.
    const u = Math.abs(tuned(clamp01(((f[b.signal] ?? 0) - b.restMu) / Math.max(1e-3, b.amp * 0.8)), this.tune));
    return this.filt.filter(-0.45 + 1.45 * smooth(u), nowMs / 1000);
  }
}

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => x * x * (3 - 2 * x);

export class MappingRuntime {
  private x?: AxisRuntime;
  private y?: AxisRuntime;
  hold?: HoldDetector;
  constructor(public mapping: ControlMapping) {
    if (mapping.x) this.x = new AxisRuntime(mapping.x, mapping.tune?.x);
    if (mapping.y) this.y = new AxisRuntime(mapping.y, mapping.tune?.y);
    const a = mapping.action;
    if (a) {
      this.hold = new HoldDetector(mapping.tune?.action?.holdMs ?? a.holdMs);
      // Personal threshold: well on the way to the discovered movement, never inside resting noise.
      this.hold.setBaseline(a.restMu, a.restSd);
      this.hold.refractoryMs = 700;
      if (!a.signal.startsWith("blink")) this.hold.pauseMs = 3000;       // people smile and talk for longer than they blink
      this.hold.threshold = Math.max(a.restMu + (mapping.tune?.action?.level ?? ACTION_LEVEL) * a.amp, a.restMu + 3 * a.restSd);
    }
  }

  /** The general "long blink length" setting; a hold time set in Fine-tune for this signal wins. */
  set holdMs(ms: number) { if (this.hold && this.mapping.tune?.action?.holdMs === undefined && this.mapping.action?.signal.startsWith("blink")) this.hold.holdMs = ms; }

  update(f: SignalFrame, nowMs: number): MappedOutput {
    const sx = this.x ? this.x.value(f, nowMs) : 0;
    const sy = this.y ? this.y.value(f, nowMs) : 0;
    let action = false, actionHeld = false, pauseToggle = false, actionLevel = 0;
    const a = this.mapping.action;
    if (a && this.hold) {
      // A long blink closes both eyes; one eye half shut (looking down, squinting) is not enough.
      const v = a.both ? Math.min(f.blinkL ?? a.restMu, f.blinkR ?? a.restMu) : f[a.signal] ?? a.restMu;
      const ev = this.hold.update(v, nowMs);
      action = ev.fired; actionHeld = ev.active; pauseToggle = ev.longHold;
      actionLevel = clamp01((v - a.restMu) / Math.max(1e-3, a.amp));
    }
    return { steer: [Math.max(-1, Math.min(1, sx)), Math.max(-1, Math.min(1, sy))], action, actionHeld, actionLevel, pauseToggle };
  }

  /** The face went out of view. */
  lost() { this.hold?.reset(); }

  /** Current learned range for two-way axes (logged as range-of-motion metrics). */
  rom(): { x?: number; y?: number } {
    const span = (r?: AxisRuntime) => (r?.cal ? r.cal.state.hi - r.cal.state.lo : undefined);
    return { x: span(this.x), y: span(this.y) };
  }
}
