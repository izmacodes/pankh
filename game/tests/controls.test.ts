import { describe, expect, it } from "vitest";
import { PERSONAS, simulatePersona, type Persona } from "../src/adapt/personas";
import { MappingRuntime } from "../src/adapt/mapping";
import type { ControlMapping } from "../src/adapt/abilityDiscovery";
import type { SignalFrame, SignalName } from "../src/adapt/signals";
import { Game } from "../src/core/game";
import { LEVELS } from "../src/core/levels";
import { HeadStepper } from "../src/ui/menuScanner";
import { isSwitchKey } from "../src/input/providers/switchScan";
import { ScanController } from "../src/adapt/scanning";

const gauss = () => Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * Math.cos(2 * Math.PI * Math.random());
const REST = (p: Persona): SignalFrame => Object.fromEntries(Object.keys(p.abilities).map((s) => [s, (s.startsWith("head") ? 0.7 : 0.015) * gauss() + (s.startsWith("blink") ? 0.05 : 0)]));
/** The frame a persona makes when moving `signal` fully. */
const moving = (p: Persona, ...sig: [SignalName, number][]): SignalFrame => { const f = REST(p); for (const [s, k] of sig) f[s] = (f[s] ?? 0) + (p.abilities[s] ?? 0) * k; return f; };
const game = (m: ControlMapping, level = 0) => new Game(LEVELS[level], { mode: "journey", control: m.mode, speedScale: 1, assist: 1, ddaLocked: false, coop: false });

/** Replays a 30 Hz signal trace through the real mapping and the real game loop (60 Hz). */
class Player {
  rt: MappingRuntime; g: Game; t = 0; scan = new ScanController(3, 1200); lane = -1; lastF: SignalFrame = {};
  boosts = 0; pauses = 0;
  constructor(public p: Persona, public m = simulatePersona(p).mapping) { this.rt = new MappingRuntime(m); this.g = game(m); }
  play(ms: number, frame: () => SignalFrame, until?: () => boolean): number {
    const t0 = this.t;
    while (this.t - t0 < ms) {
      const o = this.rt.update(frame(), this.t); this.pauses += +o.pauseToggle; this.boosts += +o.action;
      for (let k = 0; k < 2; k++) {
        let lane: number | undefined;
        if (this.m.mode === "scan") { this.scan.tick(this.t); if (o.action && !k) lane = this.scan.press(this.t); }
        this.g.update(1 / 60, { steer: o.steer, abs: true, action: o.action && !k, lane });
        this.t += 1000 / 60;
      }
      if (until?.()) return this.t - t0;
    }
    return until ? Infinity : this.t - t0;
  }
}

describe("what was discovered is what flies the bird", () => {
  for (const p of PERSONAS) it(`${p.name}: 60 s at rest triggers nothing`, () => {
    const pl = new Player(p);
    pl.play(60_000, () => REST(p));
    expect(pl.boosts).toBe(0); expect(pl.pauses).toBe(0);
    if (pl.m.mode === "full3d") expect(Math.abs(pl.g.target.x)).toBeLessThan(1);
  });
  it("head player: turning left, turning right and nodding respond within 150 ms, the right way", () => {
    const p = PERSONAS[0];
    for (const [k, dir] of [[-1, -1], [1, 1]]) {
      const pl = new Player(p); pl.play(2000, () => REST(p));
      const x0 = pl.g.target.x, ms = pl.play(1000, () => moving(p, ["headYaw", k]), () => Math.sign(pl.g.target.x - x0) === dir && Math.abs(pl.g.target.x - x0) > 1.5);
      expect(ms, `turn ${k}`).toBeLessThanOrEqual(150);
    }
    const pl = new Player(p); pl.play(2000, () => REST(p));
    const y0 = pl.g.target.y, ms = pl.play(1000, () => moving(p, ["headPitch", 1]), () => Math.abs(pl.g.target.y - y0) > 0.8);
    expect(ms).toBeLessThanOrEqual(150);
  });
  it("boost: fires once, as soon as the player's hold time is reached", () => {
    const p = PERSONAS[0], pl = new Player(p), a = pl.m.action!;
    pl.play(1000, () => REST(p));
    const ms = pl.play(3000, () => moving(p, [a.signal, 1]), () => pl.g.boostT > 0);
    expect(ms).toBeGreaterThanOrEqual(a.holdMs - 40); expect(ms).toBeLessThanOrEqual(a.holdMs + 150);
    pl.play(1000, () => moving(p, [a.signal, 1])); expect(pl.boosts).toBe(1);
  });
  it("neck-held-still player steers with the mouth and never with the head", () => {
    const p = PERSONAS[1], pl = new Player(p); pl.play(1500, () => REST(p));
    pl.play(500, () => ({ ...REST(p), headYaw: 20, headPitch: 15 })); expect(Math.abs(pl.g.target.x)).toBeLessThan(1);
    const before = pl.g.target.x; pl.play(500, () => moving(p, ["mouthShift", 1])); expect(Math.abs(pl.g.target.x - before)).toBeGreaterThan(2);
  });
  it("one-eyebrow player chooses the lit lane", () => {
    const p = PERSONAS[2], pl = new Player(p); pl.play(500, () => REST(p));
    const ms = pl.play(4000, () => { const want = pl.scan.index === 2; return want ? moving(p, ["browOuterL", 1]) : REST(p); }, () => pl.g.lane === 2);
    expect(ms).toBeLessThan(4000);
  });
  it("every simulated body finishes Dawn Fields with its own controls", () => {
    for (const p of PERSONAS) { const pl = new Player(p); pl.play(240_000, () => REST(p), () => pl.g.state === "complete"); expect(pl.g.state, p.name).toBe("complete"); }
  });
  it("each side keeps its own range: a weaker left still reaches the left edge", () => {
    const m: ControlMapping = { mode: "lanes2d", source: "manual", createdAt: 0, x: { kind: "bidir", signal: "headYaw", restMu: 2, amp: 20, sign: 1, ampLo: 6, ampHi: 20 } };
    const end = (v: number) => { const rt = new MappingRuntime(m); let o = rt.update({ headYaw: 2 }, 0); for (let t = 33; t < 900; t += 33) o = rt.update({ headYaw: v }, t); return o.steer[0]; };
    expect(end(-4)).toBeLessThan(-0.95); expect(end(22)).toBeGreaterThan(0.95); expect(end(8)).toBeLessThan(0.5);
  });
  it("fine-tune: sensitivity, dead zone and hold time change the result, and reset restores it", () => {
    const base: ControlMapping = { mode: "full3d", source: "manual", createdAt: 0, x: { kind: "bidir", signal: "headYaw", restMu: 0, amp: 20, sign: 1 }, action: { signal: "blinkR", restMu: 0.1, restSd: 0.02, amp: 0.8, holdMs: 400 } };
    const run = (tune: ControlMapping["tune"], yaw: number) => { const rt = new MappingRuntime({ ...base, tune }); let o = rt.update({ headYaw: 0 }, 0); for (let t = 33; t < 1900; t += 33) o = rt.update({ headYaw: t < 1000 ? 0 : yaw }, t); return o.steer[0]; };
    expect(run({ x: { gain: 2 } }, 6)).toBeGreaterThan(run(undefined, 6) * 1.5);
    expect(run({ x: { dead: 0.4 } }, 8)).toBe(0); expect(run(undefined, 8)).toBeGreaterThan(0);
    const fires = (holdMs?: number) => { const rt = new MappingRuntime({ ...base, tune: holdMs ? { action: { holdMs } } : undefined }); for (let t = 0; t < 3000; t += 10) if (rt.update({ blinkR: t < 100 ? 0.1 : 0.9 }, t).action) return t - 100; return -1; };
    expect(fires()).toBeCloseTo(400, -2); expect(fires(800)).toBeCloseTo(800, -2);
  });
});

describe("menus by head", () => {
  const run = (f: (t: number) => number, ms: number) => { const s = new HeadStepper(); const out: number[] = []; for (let t = 0; t < ms; t += 16) { const d = s.update(f(t), t + 1); if (d) out.push(d); } return out; };
  it("a minute of noisy stillness, even slightly off-centre, moves nothing", () => { expect(run(() => 0.2 + gauss() * 0.15, 60_000)).toEqual([]); });
  it("a glance moves nothing; a held turn moves once; the next needs a return to the middle", () => {
    expect(run((t) => (t > 500 && t < 700 ? 1 : 0), 3000)).toEqual([]);
    expect(run((t) => (t > 500 ? 1 : 0), 10_000)).toEqual([1]);
    expect(run((t) => (Math.floor(t / 1000) % 2 ? -1 : 0), 4900)).toEqual([-1, -1]);
  });
  it("starting the menu with the head already turned moves nothing", () => { expect(run(() => 0.9, 5000)).toEqual([]); });
});

it("one switch: any key except the ones that mean something else, or exactly the chosen key", () => {
  expect(["Space", "Enter", "KeyJ", "Digit4"].every((k) => isSwitchKey("", k))).toBe(true);
  expect(["Tab", "Escape", "ArrowLeft", "KeyP", "KeyE", "KeyV", "ShiftLeft"].some((k) => isSwitchKey("", k))).toBe(false);
  expect([isSwitchKey("key:KeyJ", "KeyJ"), isSwitchKey("key:KeyJ", "Space")]).toEqual([true, false]);
});
