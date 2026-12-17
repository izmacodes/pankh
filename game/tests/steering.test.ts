import { describe, expect, it } from "vitest";
import { AbilityDiscovery, PROMPTS, PACES, phaseAt, type ControlMapping } from "../src/adapt/abilityDiscovery";
import { MappingRuntime } from "../src/adapt/mapping";
import type { SignalFrame, SignalName } from "../src/adapt/signals";

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
const rest = (): SignalFrame => ({ headYaw: gauss() * 0.6, headPitch: gauss() * 0.6, headRoll: gauss() * 0.6, gazeH: gauss() * 0.03, jawOpen: 0.03 + Math.abs(gauss()) * 0.01, browUp: 0.04 + gauss() * 0.01, browOuterL: 0.03, browOuterR: 0.03, smileL: 0.02, smileR: 0.02, mouthShift: gauss() * 0.01, blinkL: 0.08 + gauss() * 0.02, blinkR: 0.08 + gauss() * 0.02, cheekPuff: 0 });
const HEAD: ControlMapping = { mode: "full3d", source: "discovery", createdAt: 0,
  x: { kind: "bidir", signal: "headYaw", restMu: 0, amp: 16, sign: 1 }, y: { kind: "bidir", signal: "headPitch", restMu: 0, amp: 11, sign: 1 },
  action: { signal: "jawOpen", restMu: 0.03, restSd: 0.02, amp: 0.6, holdMs: 450 } };

describe("steering holds and centres", () => {
  it("a turn held for 20 seconds keeps steering all the way", () => {
    const rt = new MappingRuntime(HEAD); let o = rt.update(rest(), 0);
    for (let t = 33; t < 3000; t += 33) o = rt.update(rest(), t);
    for (let t = 3000; t < 23_000; t += 33) o = rt.update({ ...rest(), headYaw: -15 + gauss() * 0.6 }, t);
    expect(o.steer[0]).toBeLessThan(-0.85);
    for (let t = 23_000; t < 24_000; t += 33) o = rt.update(rest(), t);
    expect(Math.abs(o.steer[0])).toBeLessThan(0.05);                  // and the middle is still the middle
  });
  it("the player sits a little differently than in the warm-up: straight ahead becomes the new middle", () => {
    const rt = new MappingRuntime(HEAD); let o = rt.update(rest(), 0);
    for (let t = 33; t < 4000; t += 33) o = rt.update({ ...rest(), headYaw: 5 + gauss() * 0.5 }, t);
    expect(o.steer[0]).toBe(0);
    for (let t = 4000; t < 4400; t += 33) o = rt.update({ ...rest(), headYaw: -10 }, t);
    expect(o.steer[0]).toBeLessThan(-0.6);
  });
  it("small head drift, natural blinks and talking never steer, boost or pause (3 minutes)", () => {
    for (const action of [HEAD.action!, { signal: "blinkR" as SignalName, restMu: 0.08, restSd: 0.02, amp: 0.75, holdMs: 400, both: true }]) {
      const rt = new MappingRuntime({ ...HEAD, action }); let fired = 0, paused = 0, steered = 0;
      for (let t = 0; t < 180_000; t += 33) {
        const f = rest();
        f.headYaw! += 1.4 * Math.sin(t / 4000); f.headPitch! += 1.0 * Math.sin(t / 5300);       // breathing, sway
        if (t % 3500 < 180) f.blinkL = f.blinkR = 0.85;                                         // natural blinks
        if (t % 20_000 < 9000) f.jawOpen = 0.05 + 0.4 * Math.max(0, Math.sin(t / 45));           // speech: 3 to 4 syllables a second
        const o = rt.update(f, t); fired += +o.action; paused += +o.pauseToggle; steered += +(Math.abs(o.steer[0]) > 0.02 || Math.abs(o.steer[1]) > 0.02);
      }
      expect([action.signal, fired, paused, steered]).toEqual([action.signal, 0, 0, 0]);
    }
  });
  it("eyes left/right reach full steering within 150 ms", () => {
    const m: ControlMapping = { ...HEAD, mode: "lanes2d", y: undefined, x: { kind: "bidir", signal: "gazeH", restMu: 0, amp: 0.35, sign: 1 } };
    const rt = new MappingRuntime(m); let t = 0; for (; t < 2000; t += 33) rt.update(rest(), t);
    const t0 = t; let o = rt.update({ gazeH: 0.35 }, t); while (o.steer[0] < 0.6 && t - t0 < 1000) { t += 33; o = rt.update({ gazeH: 0.35 + gauss() * 0.02 }, t); }
    expect(t - t0).toBeLessThanOrEqual(150);
  });
  it("a signal that is already active when control starts does not fire until it was let go once", () => {
    const rt = new MappingRuntime(HEAD); let n = 0;
    for (let t = 0; t < 3000; t += 33) n += +rt.update({ ...rest(), jawOpen: 0.6 }, t).action;
    expect(n).toBe(0);
  });
  it("frames missing while the face is out of view are not a long hold", () => {
    const rt = new MappingRuntime(HEAD); let n = 0; for (let t = 0; t < 500; t += 33) rt.update(rest(), t);
    rt.update({ ...rest(), jawOpen: 0.6 }, 533); const o = rt.update({ ...rest(), jawOpen: 0.6 }, 5000); n += +o.action + +o.pauseToggle;
    expect(n).toBe(0);
  });
});

/** Plays the warm-up like a person: reacts late, moves as soon as the move is named, holds briefly, returns. */
function person(can: Partial<Record<SignalName, [string, number]>>, delay: number, hold = 900) {
  const d = new AbilityDiscovery(); d.start(0); const P = PACES.standard, one = P.rest + P.move;
  for (let t = 0; t < PROMPTS.length * 2 * one; t += 33) {
    const f = rest(), n = Math.floor(t / one), since = t - n * one - P.rest - delay, ph = phaseAt(t), p = PROMPTS[Math.floor(n / 2)]; void ph;
    const k = Math.max(0, Math.min(1, since / 250, (hold + 500 - since) / 250)), dir = p.twoWay ? (n % 2 ? 1 : -1) : 1;
    for (const [s, [id, amp]] of Object.entries(can) as [SignalName, [string, number]][]) if (id === p.id) f[s] = (f[s] ?? 0) + amp * dir * k;
    d.push(f, t);
  }
  return d.analyse();
}
describe("the warm-up understands real timing", () => {
  for (const delay of [250, 700, 1100, 1700]) it(`moves that start ${delay} ms after the request and are held briefly`, () => {
    const r = person({ headYaw: ["turn", 15], headPitch: ["nod", 10], blinkL: ["blink", 0.7], blinkR: ["blink", 0.7] }, delay);
    expect(r.mapping.mode).toBe("full3d");
    expect(r.mapping.x).toMatchObject({ signal: "headYaw", sign: 1 }); expect(r.mapping.y).toMatchObject({ signal: "headPitch" }); expect(r.mapping.action?.signal).toMatch(/blink/);
    expect((r.mapping.x as any).amp).toBeGreaterThan(12);
  });
  it("eyes left/right are found when the head cannot turn", () => {
    const r = person({ gazeH: ["eyes", 0.4], blinkL: ["blink", 0.7], blinkR: ["blink", 0.7] }, 500);
    expect(r.mapping).toMatchObject({ mode: "lanes2d", x: { kind: "bidir", signal: "gazeH" } });
  });
  it("left/right moves are never given the up/down job", () => {
    const r = person({ headYaw: ["turn", 15], gazeH: ["eyes", 0.4], mouthShift: ["side", 0.4], blinkL: ["blink", 0.7], blinkR: ["blink", 0.7] }, 500);
    expect((r.mapping.x as any).signal).toBe("headYaw"); expect(r.mapping.y).toBeUndefined();
  });
});
