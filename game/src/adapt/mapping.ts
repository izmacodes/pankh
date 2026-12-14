/**
 * Runs a ControlMapping (from Ability Discovery or manual setup) on live SignalFrames and
 * produces steering/action. Two-way axes keep learning the player's range online
 * (RangeCalibrator); actions use personal thresholds with hold-time (HoldDetector).
 */
import type { AxisBinding, ControlMapping } from "./abilityDiscovery";
import { RangeCalibrator } from "./calibration";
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

class AxisRuntime {
  cal?: RangeCalibrator;
  filt = new OneEuroFilter(1.2, 0.03);
  constructor(public b: AxisBinding) {
    if (b.kind === "bidir") {
      const span = Math.max(1e-3, b.amp * 0.9); // reach full steer slightly before the discovered extreme
      this.cal = new RangeCalibrator({ centre: b.restMu, lo: b.restMu - span, hi: b.restMu + span });
      this.cal.minHalfSpan = b.amp * 0.6;
    }
  }
  value(f: SignalFrame, nowMs: number): number {
    const b = this.b;
    if (b.kind === "bidir") {
      const raw = this.filt.filter(f[b.signal] ?? b.restMu, nowMs / 1000);
      this.cal!.push(raw, nowMs);
      return b.sign * this.cal!.map(raw);
    }
    if (b.kind === "pair") {
      const p = clamp01(((f[b.pos] ?? 0) - b.restPos) / Math.max(1e-3, b.ampPos * 0.8));
      const n = clamp01(((f[b.neg] ?? 0) - b.restNeg) / Math.max(1e-3, b.ampNeg * 0.8));
      return this.filt.filter(p - n, nowMs / 1000);
    }
    // One-way: hold to climb, relax to glide down gently.
    const u = clamp01(((f[b.signal] ?? 0) - b.restMu) / Math.max(1e-3, b.amp * 0.8));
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
    if (mapping.x) this.x = new AxisRuntime(mapping.x);
    if (mapping.y) this.y = new AxisRuntime(mapping.y);
    const a = mapping.action;
    if (a) {
      this.hold = new HoldDetector(a.holdMs);
      // Personal threshold: halfway to the discovered amplitude, never inside resting noise.
      this.hold.setBaseline(a.restMu, a.restSd);
      this.hold.threshold = Math.max(a.restMu + 0.5 * a.amp, a.restMu + 3 * a.restSd);
    }
  }

  set holdMs(ms: number) { if (this.hold && this.mapping.action?.signal.startsWith("blink")) this.hold.holdMs = ms; }

  update(f: SignalFrame, nowMs: number): MappedOutput {
    const sx = this.x ? this.x.value(f, nowMs) : 0;
    const sy = this.y ? this.y.value(f, nowMs) : 0;
    let action = false, actionHeld = false, pauseToggle = false, actionLevel = 0;
    const a = this.mapping.action;
    if (a && this.hold) {
      const v = f[a.signal] ?? a.restMu;
      const ev = this.hold.update(v, nowMs);
      action = ev.fired; actionHeld = ev.active; pauseToggle = ev.longHold;
      actionLevel = clamp01((v - a.restMu) / Math.max(1e-3, a.amp));
    }
    return { steer: [Math.max(-1, Math.min(1, sx)), Math.max(-1, Math.min(1, sy))], action, actionHeld, actionLevel, pauseToggle };
  }

  /** Current learned range for two-way axes (logged as range-of-motion metrics). */
  rom(): { x?: number; y?: number } {
    const span = (r?: AxisRuntime) => (r?.cal ? r.cal.state.hi - r.cal.state.lo : undefined);
    return { x: span(this.x), y: span(this.y) };
  }
}
