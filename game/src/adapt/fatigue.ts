/**
 * Rest suggestions (honest framing: an engagement aid, NOT medical fatigue detection).
 * Compares the latest 60 s with the first 60 s of play:
 *   range-of-motion amplitude ↓, reaction time ↑, blink rate ↑, face-lost events ↑,
 *   plus controllability of the mapped action (peak activation vs. discovery amplitude).
 * Index F = weighted sum of relative changes; F > threshold → slow the game 15% + suggest a rest.
 */
interface SecondAgg { rom: number; rt: number[]; blinks: number; lost: number; peaks: number[]; }

export class FatigueMonitor {
  private secs: SecondAgg[] = [];
  private cur: SecondAgg = { rom: 0, rt: [], blinks: 0, lost: 0, peaks: [] };
  private curSec = -1;
  private lastPromptMs = -Infinity;
  index = 0;
  simulated = false;

  constructor(public threshold = 2, public windowSec = 60, public cooldownMs = 120000) {}

  private roll(nowMs: number) {
    const s = Math.floor(nowMs / 1000);
    if (this.curSec === -1) this.curSec = s;
    while (s > this.curSec) { this.secs.push(this.cur); this.cur = { rom: 0, rt: [], blinks: 0, lost: 0, peaks: [] }; this.curSec++; }
  }
  romSample(span: number, nowMs: number) { this.roll(nowMs); this.cur.rom = Math.max(this.cur.rom, span); }
  reaction(ms: number, nowMs: number) { this.roll(nowMs); this.cur.rt.push(ms); }
  blink(nowMs: number) { this.roll(nowMs); this.cur.blinks++; }
  faceLost(nowMs: number) { this.roll(nowMs); this.cur.lost++; }
  actionPeak(level: number, nowMs: number) { this.roll(nowMs); this.cur.peaks.push(level); }

  private agg(list: SecondAgg[]) {
    const all = <T,>(f: (s: SecondAgg) => T[]) => list.flatMap(f);
    const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    return {
      rom: avg(list.map((s) => s.rom).filter((x) => x > 0)),
      rt: avg(all((s) => s.rt)),
      blink: list.reduce((a, s) => a + s.blinks, 0) / Math.max(1, list.length) * 60,
      lost: list.reduce((a, s) => a + s.lost, 0),
      peak: avg(all((s) => s.peaks)),
    };
  }

  /** Returns true when a rest should be suggested now. */
  evaluate(nowMs: number): boolean {
    this.roll(nowMs);
    if (this.simulated) this.index = 3;
    else {
      if (this.secs.length < this.windowSec * 2) return false;
      const a = this.agg(this.secs.slice(0, this.windowSec));
      const b = this.agg(this.secs.slice(-this.windowSec));
      const rel = (x: number, y: number) => (x > 1e-6 ? (y - x) / x : 0);
      const romDrop = Math.max(0, -rel(a.rom, b.rom));
      const rtRise = Math.max(0, rel(a.rt, b.rt));
      const blinkRise = Math.max(0, rel(a.blink, b.blink));
      const lostRise = Math.max(0, b.lost - a.lost) / 5;
      const peakDrop = Math.max(0, -rel(a.peak, b.peak));
      // Weights: a 40% drop in controllability alone (peakDrop .4 * 5 = 2) reaches the threshold.
      this.index = 3 * romDrop + 2 * rtRise + 1 * blinkRise + 1 * lostRise + 5 * peakDrop;
    }
    if (this.index > this.threshold && nowMs - this.lastPromptMs > this.cooldownMs) {
      this.lastPromptMs = nowMs;
      return true;
    }
    return false;
  }
}
