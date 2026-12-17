import { describe, expect, it } from "vitest";
import { Game } from "../src/core/game";
import { LEVELS, Spawner, type Entity } from "../src/core/levels";
import { GhostRecorder, ghostAt, ordinal, placeNow } from "../src/core/ghost";
import { dailyFor, recordDaily } from "../src/data/daily";
import { DDA } from "../src/adapt/dda";
import type { Progress } from "../src/ui/progress";

const still = { steer: [0, 0] as [number, number], abs: true, action: false };
const make = () => { const g = new Game(LEVELS[1], { mode: "challenge", control: "full3d", speedScale: 1, assist: 1, ddaLocked: true, coop: false }); g.entities = []; (g.spawner as any).fill = () => {}; return g; };
const put = (g: Game, e: Partial<Entity>) => g.entities.push({ id: 900 + g.entities.length, done: false, x: 0, y: 1.2, z: g.bird.z - 3, kind: "cloud", ...e } as Entity);
const run = (g: Game, s = 1.2) => { for (let t = 0; t < s; t += 1 / 60) g.update(1 / 60, still); return g.drainEvents(); };

describe("close calls", () => {
  it("passing a cloud narrowly gives a bonus, a wide berth does not, a bump does not", () => {
    for (const [x, kind] of [[2, "close"], [4, ""], [0.5, "hit"]] as const) {
      const g = make(); put(g, { x }); const ev = run(g).map((e) => e.type);
      expect(ev.includes("close"), `x=${x}`).toBe(kind === "close"); expect(ev.includes("hit")).toBe(kind === "hit");
    }
  });
});

describe("power-ups", () => {
  it("a shield takes exactly one bump", () => {
    const g = make(); put(g, { kind: "power", power: "shield" }); run(g, 0.6); expect(g.shield).toBe(true);
    put(g, {}); run(g); expect(g.stats.hits).toBe(0); expect(g.feathers).toBe(3); expect(g.shield).toBe(false);
    put(g, {}); run(g); expect(g.stats.hits).toBe(1);
  });
  it("double points doubles a diya, and runs out", () => {
    const g = make(); put(g, { kind: "power", power: "double" }); run(g, 0.6); const was = g.stats.score;
    put(g, { kind: "diya" }); run(g, 0.6); expect(g.stats.score - was).toBe(20);
    run(g, 10); expect(g.doubleT).toBe(0);
  });
  it("a magnet reaches further, and missing a power-up costs nothing", () => {
    const g = make(), m = g.magnet; put(g, { kind: "power", power: "magnet" }); run(g, 0.6); expect(g.magnet).toBeGreaterThan(m + 2);
    const h = make(); put(h, { kind: "power", power: "shield", x: 5 }); run(h); expect(h.stats.missed).toBe(0); expect(h.accuracy).toBeNull();
  });
  it("every sky has some, reachable in every way of playing, and never inside an obstacle", () => {
    for (const L of LEVELS) for (const opt of [{ lanes: false }, { lanes: true }, { lanes: false, grid: true }]) {
      const out: Entity[] = []; new Spawner(L, opt).fill(-L.length, new DDA(0.7, 0.15, 0.1, 0.5).params(), out);
      const p = out.filter((e) => e.kind === "power"); expect(p.length, L.name).toBeGreaterThanOrEqual(2);
      for (const e of p) expect(out.some((c) => c.kind === "cloud" && Math.hypot(c.x - e.x, c.y - e.y, c.z - e.z) < 1.6)).toBe(false);
      if (opt.lanes) p.forEach((e) => expect([-3.4, 0, 3.4]).toContain(e.x));
    }
  });
});

describe("ghost birds", () => {
  it("replay the flown path, between samples too, and stop at its end", () => {
    const r = new GhostRecorder(); for (let t = 0; t <= 2000; t += 16) r.push(t, { x: t / 1000, y: 1, z: -t / 100 });
    const g = r.done("Asha", 100); expect(ghostAt(g, 1000).x).toBeCloseTo(1, 0); expect(ghostAt(g, 1100).z).toBeCloseTo(-11, 0);
    expect(ghostAt(g, 1500).over).toBe(false); expect(ghostAt(g, 9000).over).toBe(true);
  });
  it("say who is in front", () => { expect(placeNow(-50, [-60, -20])).toBe(2); expect(placeNow(-50, [])).toBe(1); expect([1, 2, 3, 4, 11, 21].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "21st"]); });
});

describe("daily challenge", () => {
  it("is the same all day and for everyone, and changes the next day", () => {
    const a = dailyFor(new Date(2026, 11, 18, 1)), b = dailyFor(new Date(2026, 11, 18, 23)), c = dailyFor(new Date(2026, 11, 19));
    expect(a).toEqual(b); expect(c.level.seed).not.toBe(a.level.seed);
  });
  it("counts a streak once per day and starts again after a gap", () => {
    const p = { stickers: {} } as unknown as Progress, d = (n: number) => new Date(2026, 11, n);
    expect(recordDaily(p, d(30))).toBe(true); expect(recordDaily(p, d(30))).toBe(false); recordDaily(p, d(31)); recordDaily(p, d(32)); expect(p.daily).toMatchObject({ streak: 3, total: 3 });
    recordDaily(p, d(35)); expect(p.daily).toMatchObject({ streak: 1, total: 4 });
  });
});
