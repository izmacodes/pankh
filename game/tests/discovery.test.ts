import { describe, expect, it } from "vitest";
import { AbilityDiscovery, PROMPTS, PROMPT_MS, PACES, phaseAt, assignControls, pearson } from "../src/adapt/abilityDiscovery";
import { MappingRuntime } from "../src/adapt/mapping";
import { PERSONAS, simulatePersona } from "../src/adapt/personas";

describe("Ability Discovery", () => {
  it("standard pace takes under a minute; relaxed pace gives each move ≥ 3.5 s", () => {
    expect(PROMPTS.length * PROMPT_MS).toBeLessThan(60000);
    expect(PACES.relaxed.move).toBeGreaterThanOrEqual(3500);
    expect(phaseAt(PROMPTS.length * 2 * (PACES.relaxed.rest + PACES.relaxed.move) - 10, PROMPTS.length, "relaxed").done).toBe(false);
  });
  it("phase timeline: rest → move → rest → move per prompt", () => {
    expect(phaseAt(0).kind).toBe("rest");
    expect(phaseAt(1500).kind).toBe("move");
    expect(phaseAt(1500).rep).toBe(0);
    expect(phaseAt(PROMPT_MS - 10).rep).toBe(1);
    expect(phaseAt(PROMPTS.length * PROMPT_MS + 1).done).toBe(true);
  });

  it("good head control → full 3D with head turn steering", () => {
    const r = simulatePersona(PERSONAS[0]);
    expect(r.mapping.mode).toBe("full3d");
    expect(r.mapping.x?.kind === "bidir" && r.mapping.x.signal).toBe("headYaw");
    expect(r.mapping.action).toBeDefined();
  });

  it("head held still → different signals, still a complete game", () => {
    const r = simulatePersona(PERSONAS[1]);
    expect(r.mapping.mode).toBe("full3d");
    expect(r.mapping.x?.kind === "bidir" && r.mapping.x.signal).toBe("mouthShift");
    const used = [r.mapping.y && r.mapping.y.kind !== "pair" ? r.mapping.y.signal : "", r.mapping.action?.signal];
    expect(used.some((s) => s?.startsWith("head"))).toBe(false);
  });

  it("only one eyebrow → one-signal scanning", () => {
    const r = simulatePersona(PERSONAS[2]);
    expect(r.mapping.mode).toBe("scan");
    expect(r.mapping.action?.signal).toBe("browOuterL");
  });

  it("no movement at all → none (offer other channels)", () => {
    const r = AbilityDiscovery.fromGenerator(() => Math.random() * 0.01).analyse();
    expect(r.mapping.mode).toBe("none");
  });

  it("assigned roles are independent (|corr| < 0.5)", () => {
    const r = simulatePersona(PERSONAS[1]);
    const sigs = [r.mapping.x, r.mapping.y].map((a) => (a && a.kind !== "pair" ? a.signal : null)).filter(Boolean) as string[];
    if (r.mapping.action) sigs.push(r.mapping.action.signal);
    for (let i = 0; i < sigs.length; i++) for (let j = i + 1; j < sigs.length; j++) {
      const k = r.correlations[`${sigs[i]}|${sigs[j]}`] ?? r.correlations[`${sigs[j]}|${sigs[i]}`] ?? 0;
      expect(Math.abs(k)).toBeLessThan(0.5);
    }
  });

  it("mapping runtime: turning LEFT steers left, deliberate action fires", () => {
    const r = simulatePersona(PERSONAS[0]);
    const rt = new MappingRuntime(r.mapping);
    let out = rt.update({ headYaw: -16, headPitch: 0 }, 0);
    for (let t = 33; t < 600; t += 33) out = rt.update({ headYaw: -16, headPitch: 0 }, t);
    expect(out.steer[0]).toBeLessThan(-0.6);
    for (let t = 600; t < 1200; t += 33) out = rt.update({ headYaw: 16 }, t);
    expect(out.steer[0]).toBeGreaterThan(0.6);
    const a = r.mapping.action!;
    let fired = false;
    for (let t = 1200; t < 2400; t += 33) { const o = rt.update({ [a.signal]: t < 1800 ? a.restMu + a.amp : a.restMu }, t); if (o.action) fired = true; }
    expect(fired).toBe(true);
  });

  it("pearson", () => { expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1); expect(pearson([1, 2, 3, 4], [4, 3, 2, 1])).toBeCloseTo(-1); });
  it("assignControls with nothing usable", () => { expect(assignControls([], {}).mode).toBe("none"); });
});
