import { describe, expect, it } from "vitest";
import { DDA } from "../src/adapt/dda";
import { RangeCalibrator } from "../src/adapt/calibration";
import { HoldDetector, ear } from "../src/adapt/blink";
import { OneEuroFilter } from "../src/adapt/oneEuro";
import { ScanController } from "../src/adapt/scanning";
import { MotionAwareScheduler, LatencyStats } from "../src/adapt/scheduler";
import { FatigueMonitor } from "../src/adapt/fatigue";
import { matchCommand, levenshtein } from "../src/input/voiceCommands";

/** Deterministic pseudo-random for bots. */
function lcg(seed: number) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

describe("DDA", () => {
  // A bot whose success probability falls as difficulty rises: p = skill + 0.35 − 0.7·d.
  for (const skill of [0.3, 0.6, 0.9]) {
    it(`converges near 70% success for skill ${skill}`, () => {
      const dda = new DDA();
      const rnd = lcg(42 + skill * 100);
      let wins = 0, n = 0;
      for (let t = 0; t <= 300000; t += 500) {           // 5 minutes, 2 events/s
        const p = Math.min(0.98, Math.max(0.02, skill + 0.35 - 0.7 * dda.d));
        const ok = rnd() < p;
        dda.record(ok);
        dda.tick(t);
        if (t > 90000) { wins += ok ? 1 : 0; n++; }      // measure after 90 s
      }
      const rate = wins / n;
      // Where the target is reachable inside d ∈ [0,1], it must settle at 0.70 ± 0.08.
      const reachable = skill + 0.35 - 0.7 >= 0.7 - 0.08 || skill + 0.35 <= 0.7 + 0.08 ? false : true;
      if (reachable) expect(Math.abs(rate - 0.7)).toBeLessThan(0.08);
      else expect(dda.d === 0 || dda.d === 1 || Math.abs(rate - 0.7) < 0.08).toBe(true);
    });
  }
  it("does not move when locked", () => { const d = new DDA(); d.locked = true; const d0 = d.d; for (let i = 0; i < 50; i++) { d.record(true); d.tick(i * 6000); } expect(d.d).toBe(d0); });
  it("params stay in range", () => { const d = new DDA(); d.d = 1; const p = d.params(); expect(p.gap).toBeGreaterThan(1); expect(p.magnet).toBeGreaterThan(0.5); });
});

describe("RangeCalibrator", () => {
  it("maps a small personal range (±15°) to full steering", () => {
    const c = new RangeCalibrator({ centre: 0, lo: -45, hi: 45 });
    for (let i = 0; i < 900; i++) c.push(15 * Math.sin(i / 20), i * 33);
    c.fit(); c.fit(); c.fit(); c.fit(); c.fit(); c.fit();
    expect(c.map(15)).toBeGreaterThan(0.9);
    expect(c.map(-15)).toBeLessThan(-0.9);
    expect(Math.abs(c.map(0.5))).toBe(0); // dead-zone
  });
  it("always outputs within [-1, 1]", () => {
    const c = new RangeCalibrator({ centre: 0, lo: -10, hi: 10 });
    for (const v of [-1000, -11, -3, 0, 2, 9, 50, 1e6]) { const m = c.map(v); expect(m).toBeGreaterThanOrEqual(-1); expect(m).toBeLessThanOrEqual(1); }
  });
  it("does not become over-sensitive when the player sits still", () => {
    const c = new RangeCalibrator({ centre: 0, lo: -15, hi: 15 }); c.minHalfSpan = 9;
    for (let i = 0; i < 900; i++) c.push(0.3 * Math.sin(i), i * 33);
    for (let k = 0; k < 20; k++) c.fit();
    expect(c.map(3)).toBeLessThan(0.4); // a tiny 3° wobble must not steer hard
  });
  it("guided calibration sets centre and extremes", () => {
    const c = new RangeCalibrator(); c.setFromSamples([1, 1.2, 0.8], [-12, -11, 13, 14]);
    expect(c.state.centre).toBeCloseTo(1, 1); expect(c.state.hi).toBeGreaterThan(12); expect(c.state.lo).toBeLessThan(-10);
  });
});

describe("HoldDetector (deliberate blink)", () => {
  const run = (closedMs: number) => {
    const d = new HoldDetector(400); let fired = 0, t = 0;
    for (let i = 0; i < 90; i++) { d.update(0.05 + (i % 3) * 0.01, t); t += 33; }   // baseline
    for (; t < 3000 + 90 * 33; t += 33) {
      const inBlink = t > 4000 && t < 4000 + closedMs;
      if (d.update(inBlink ? 0.9 : 0.06, t).fired) fired++;
    }
    return fired;
  };
  it("ignores a natural 150 ms blink", () => expect(run(150)).toBe(0));
  it("fires exactly once for a 500 ms deliberate blink", () => expect(run(500)).toBe(1));
  it("long hold ≥ 2 s raises pause (once)", () => {
    const d = new HoldDetector(400); d.setBaseline(0.05, 0.01); let pause = 0, fired = 0;
    for (let t = 0; t < 4000; t += 33) { const e = d.update(t > 100 && t < 2700 ? 0.9 : 0.05, t); if (e.longHold) pause++; if (e.fired) fired++; }
    expect(pause).toBe(1); expect(fired).toBe(1); // boost fires at 400 ms, pause at 2 s
  });
  it("EAR of an open eye > closed eye", () => {
    const open: [number, number][] = [[0, 0], [1, 1], [2, 1], [3, 0], [2, -1], [1, -1]];
    const closed: [number, number][] = [[0, 0], [1, 0.1], [2, 0.1], [3, 0], [2, -0.1], [1, -0.1]];
    expect(ear(open)).toBeCloseTo(2 / 3, 3); expect(ear(closed)).toBeLessThan(0.1);
  });
});

describe("OneEuroFilter", () => {
  it("reduces jitter on a still signal", () => {
    const f = new OneEuroFilter(1, 0.02); const rnd = lcg(1); let out: number[] = [];
    for (let i = 0; i < 200; i++) out.push(f.filter(rnd() - 0.5, i / 30));
    out = out.slice(50);
    const sd = Math.sqrt(out.reduce((a, b) => a + b * b, 0) / out.length);
    expect(sd).toBeLessThan(0.15); // raw sd ≈ 0.29
  });
  it("follows a fast move with little lag", () => {
    const f = new OneEuroFilter(1, 0.05); let y = 0;
    for (let i = 0; i < 30; i++) y = f.filter(i < 5 ? 0 : 10, i / 30);
    expect(y).toBeGreaterThan(9);
  });
});

describe("ScanController", () => {
  it("cycles lanes and selects the lit one", () => {
    const s = new ScanController(3, 1000, 600, 3000, false);
    s.tick(1); s.tick(1100); expect(s.index).toBe(1);
    expect(s.press(1700)).toBe(1);
  });
  it("slows down after repeated late presses", () => {
    const s = new ScanController(3, 1000); s.tick(1);
    s.tick(1001); s.press(1050); s.tick(2001); s.press(2050);
    expect(s.periodMs).toBeCloseTo(1100, 0);
  });
});

describe("MotionAwareScheduler", () => {
  it("runs 10 Hz when still, 30 Hz when moving or on action onset", () => {
    const s = new MotionAwareScheduler();
    for (let i = 0; i < 20; i++) s.observe(0.0005, false, 10, i * 33);
    expect(s.rateHz).toBe(10);
    for (let i = 0; i < 20; i++) s.observe(0.03, false, 10, 1000 + i * 33);
    expect(s.rateHz).toBe(30);
    for (let i = 0; i < 30; i++) s.observe(0.0005, false, 10, 2000 + i * 33);
    s.observe(0.0005, true, 10, 3100); expect(s.rateHz).toBe(30);
  });
  it("adaptive mode runs fewer inferences than fixed on a calm session", () => {
    const count = (adaptive: boolean) => {
      const s = new MotionAwareScheduler(); s.adaptive = adaptive; let n = 0;
      for (let t = 0; t < 60000; t += 1000 / 30) { const moving = (t % 10000) < 2000; s.observe(moving ? 0.02 : 0.001, false, 12, t); if (s.shouldInfer(t)) n++; }
      return n;
    };
    const fixed = count(false), adaptive = count(true);
    expect(adaptive).toBeLessThan(fixed * 0.6);
  });
  it("latency guard raises the floor", () => { const s = new MotionAwareScheduler(); for (let i = 0; i < 5; i++) s.observe(0, false, 150, i * 33); expect(s.floorHz).toBeGreaterThan(10); });
  it("latency stats p95", () => { const l = new LatencyStats(); for (let i = 1; i <= 100; i++) l.push(i); expect(l.p(0.95)).toBeGreaterThanOrEqual(94); });
});

describe("FatigueMonitor", () => {
  it("suggests rest when control amplitude drops by > 40%", () => {
    const f = new FatigueMonitor();
    let triggered = false;
    for (let s = 0; s < 130; s++) { const t = s * 1000; f.romSample(s < 60 ? 20 : 10, t); f.actionPeak(s < 60 ? 0.9 : 0.45, t); if (f.evaluate(t + 999)) triggered = true; }
    expect(triggered).toBe(true);
  });
  it("stays quiet for steady play", () => {
    const f = new FatigueMonitor(); let triggered = false;
    for (let s = 0; s < 130; s++) { const t = s * 1000; f.romSample(20, t); f.actionPeak(0.9, t); if (f.evaluate(t + 999)) triggered = true; }
    expect(triggered).toBe(false);
  });
});

describe("Voice commands", () => {
  it("levenshtein", () => { expect(levenshtein("kitten", "sitting")).toBe(3); });
  it("matches English commands", () => {
    expect(matchCommand("go left please")?.cmd).toBe("left");
    expect(matchCommand("turn right")?.cmd).toBe("right");
    expect(matchCommand("boost!")?.cmd).toBe("boost");
    expect(matchCommand("up")?.cmd).toBe("up");
    expect(matchCommand("banana")).toBeNull();
  });
});

import { interpret } from "../src/ui/voiceNav";
describe("Voice navigation", () => {
  const labels = ["discover my controls", "choose how to play", "journey", "settings and accessibility", "back", "dawn fields"];
  it("clicks a button by name, even said loosely", () => {
    expect(interpret("journey", labels)).toEqual({ kind: "click", label: "journey" });
    expect(interpret("open settings and accessibility", labels).kind).toBe("click");
    expect(interpret("dawn field", labels)).toEqual({ kind: "click", label: "dawn fields" });
  });
  it("understands next / select / back", () => {
    expect(interpret("next", ["play"])).toEqual({ kind: "move", dir: 1 });
    expect(interpret("select", ["zzz"])).toEqual({ kind: "select" });
    expect(interpret("go back", ["zzz"])).toEqual({ kind: "back" });
  });
  it("returns none for unrelated speech (so the game can explain what to say)", () => {
    expect(interpret("what a lovely day", labels).kind).toBe("none");
  });
});
describe("Voice navigation (short names)", () => {
  it("the first word of a long button name is enough", () => {
    expect(interpret("settings", ["settings and accessibility", "sticker book"])).toEqual({ kind: "click", label: "settings and accessibility" });
  });
});
