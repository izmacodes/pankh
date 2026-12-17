import { beforeEach, describe, expect, it } from "vitest";
import { Game, multiplier, type GameOptions } from "../src/core/game";
import { LEVELS } from "../src/core/levels";
import { IntentBus } from "../src/input/intentBus";
import { deviceBoard, mergeReport, periodStart, thin, type FlightRecord } from "../src/data/history";
import { NOTE, toCsv, toPdf } from "../src/data/exportReport";

const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
beforeEach(() => store.clear());
const O: GameOptions = { mode: "journey", control: "full3d", speedScale: 1, assist: 1, ddaLocked: false, coop: false };

/** Flies toward the next thing worth collecting and around what hurts. */
function autopilot(g: Game, maxS = 400) {
  const seen = new Set<string>(); const evs: string[] = [];
  for (let i = 0; i < maxS * 60 && g.state === "playing"; i++) {
    const b = g.bird, ahead = g.entities.filter((e) => !e.done && e.z < b.z - 0.5 && e.z > b.z - 30).sort((a, c) => c.z - a.z);
    const want = ahead.find((e) => e.kind === "cage") ?? ahead.find((e) => ["diya", "ring"].includes(e.kind));
    let x = want?.x ?? b.x, y = want?.y ?? b.y;
    const bad = ahead.find((e) => e.z > b.z - 8 && ((e.kind === "cloud" && Math.hypot(e.x - x, e.y - y) < 1.8) || (e.kind === "string" && x > Math.min(e.x, e.x2!) - 0.6 && x < Math.max(e.x, e.x2!) + 0.6 && Math.abs(e.y - y) < 0.9) || (e.kind === "bolt" && Math.abs(e.x - x) < 1.5)));
    if (bad) { if (bad.kind === "string") y = bad.y + (bad.y > 1.2 ? -1.6 : 1.6); else x = bad.x + (bad.x > 0 ? -2.8 : 2.8); }
    const lanes = g.lanesMode, lane = [-3.4, 0, 3.4].reduce((m, v, k, a) => (Math.abs(v - x) < Math.abs(a[m] - x) ? k : m), 0);
    g.update(1 / 60, { steer: [x / 6, (y - 1.5) / 3 + 0.1], abs: true, action: false, lane: g.opt.control === "scan" ? lane : undefined }); void lanes;
    for (const e of g.drainEvents()) { evs.push(e.type); if (e.type === "goal") seen.add(e.goal); }
  }
  return { seen, evs };
}

describe("every sky has an end and reachable goals", () => {
  for (const L of LEVELS) for (const control of ["full3d", "lanes2d", "scan"] as const) it(`${L.name}, ${control}: a good flight earns three stars`, () => {
    const stars = [0, 1, 2].map(() => { const g = new Game({ ...L, noFail: true }, { ...O, control }); const { evs } = autopilot(g); expect(g.state).toBe("complete"); expect(evs.filter((e) => e === "moment")).toHaveLength(1); expect(evs.filter((e) => e === "near")).toHaveLength(1); return g.stars(); });
    expect(Math.max(...stars), stars.join()).toBe(3);
  });
  it("objectives count live and match the stars", () => {
    const g = new Game(LEVELS[0], O); autopilot(g);
    expect(g.objectives().filter((o) => o.done)).toHaveLength(g.stars()); expect(g.objectives()[0].have).toBe(g.stats.diyas);
  });
  it("Free Flight has no gate, cannot fail and ends only when the player says so", () => {
    const g = new Game(LEVELS[3], { ...O, mode: "free" }); autopilot(g, 150);
    expect(g.state).toBe("playing"); expect(g.distance).toBeGreaterThan(LEVELS[3].length); expect(g.objectives()).toEqual([]);
    g.finish(); expect(g.state).toBe("complete");
  });
  it("streaks multiply points ×1, ×2, ×3", () => { expect([0, 4, 5, 9, 10, 40].map(multiplier)).toEqual([1, 1, 2, 2, 3, 3]); });
});

describe("Kite & Charkhi", () => {
  it("roles never mix: P1 only sideways, P2 only height and boost — for held, spoken and switch input", () => {
    const b = new IntentBus(); b.coop = true;
    b.publish({ steer: [1, 1], abs: false, action: true, conf: 1, src: "p1", player: 1 }, 0);
    let r = b.read(10); expect(r.steer).toEqual([1, 0]); expect(r.action).toBe(false); expect(r.players![0].live).toBe(true); expect(r.players![1].live).toBe(false);
    b.publish({ steer: [0, 0], abs: false, action: false, conf: 1, src: "p1", player: 1 }, 20);
    b.publish({ steer: [1, -1], abs: false, action: true, step: [1, 1], conf: 1, src: "p2", player: 2 }, 20);
    r = b.read(30); expect(r.steer).toEqual([0, -1]); expect(r.action).toBe(true); expect(r.step).toEqual([0, 1]); expect(r.players![1].action).toBe(true);
  });
  it("credits go to the player whose control did it", () => {
    const flyCoop = (steer: [number, number], at: { x: number; y: number }) => {
      const g = new Game({ ...LEVELS[0], seed: 1 }, { ...O, coop: true }); g.entities = [{ id: 1, kind: "diya", x: at.x, y: at.y, z: -8, done: false }];
      for (let i = 0; i < 90; i++) g.update(1 / 60, { steer, abs: true, action: false }); return g.stats.coop;
    };
    expect(flyCoop([0.5, -0.1], { x: 3, y: 1.2 }).p1.items).toBeGreaterThan(0); expect(flyCoop([0, 0.8], { x: 0, y: 3.6 }).p2.items).toBeGreaterThan(0);
    const g = new Game(LEVELS[0], { ...O, coop: true }); g.update(1 / 60, { steer: [0, 0], abs: true, action: true }); expect(g.stats.coop.p2.boosts).toBe(1);
  });
});

const F = (o: Partial<FlightRecord>): FlightRecord => ({ id: "a", player: "p1", name: "Asha", startedAt: 1e12, level: 1, mode: "journey", channel: "head", engine: "browser", durationMs: 60000, score: 100, stars: 1, completed: true, diyas: 5, freed: 0, hits: 0, latencyMs: 0, romYaw: 12, romPitch: null, reactionMs: 420, difficulty: 0.3, restPrompts: 1, metrics: [], synced: false, ...o });

describe("report and boards", () => {
  it("a flight known to both device and server appears once", () => {
    const srv = [{ client_id: "a", id: "s1", started_at: "2001-09-09T01:46:40", level: 1, mode: "journey", channel: "head", score: 100 }, { id: "s2", started_at: "2002-01-01T00:00:00Z", level: 2, mode: "free", channel: "keys", score: 7 }];
    const m = mergeReport([F({}), F({ id: "b", startedAt: 2e12 })], srv);
    expect(m.map((r) => [r.key, r.synced])).toEqual([["b", false], ["s2", true], ["a", true]]); expect(m[2].startedAt).toBe(1e12);
  });
  it("device board: best flight per player, per sky and controls, no Free Flight, ties share a rank", () => {
    const all = [F({}), F({ id: "b", score: 300 }), F({ id: "c", player: "p2", name: "Ravi", score: 300, synced: true }), F({ id: "d", player: "p3", name: "Zed", score: 50 }), F({ id: "e", score: 999, mode: "free" }), F({ id: "f", score: 999, channel: "keys" }), F({ id: "g", score: 999, completed: false })];
    expect(deviceBoard(all, 1, "head", 0, "p2").map((r) => [r.rank, r.handle, r.score, r.me, r.pending])).toEqual([[1, "Asha", 300, false, true], [1, "Ravi", 300, true, false], [3, "Zed", 50, false, true]]);
    expect(deviceBoard(all, 1, "head", 2e12, "p1")).toEqual([]);
  });
  it("today and this week start at local midnight", () => {
    const now = new Date(2026, 11, 17, 15, 30); expect(new Date(periodStart("today", now))).toEqual(new Date(2026, 11, 17)); expect(new Date(periodStart("week", now))).toEqual(new Date(2026, 11, 11)); expect(periodStart("all")).toBe(0);
  });
  it("long flights are thinned evenly", () => { const r = thin(Array.from({ length: 1000 }, (_, t_ms) => ({ t_ms }))); expect(r).toHaveLength(300); expect(r[150].t_ms).toBe(500); });
  it("exports hold the real rows and the not-a-diagnosis note", () => {
    const rows = mergeReport([F({})], []), sky = () => "Dawn Fields";
    const csv = toCsv(rows, sky); expect(csv).toContain("Dawn Fields"); expect(csv).toContain("420");
    const pdf = new TextDecoder("latin1").decode(toPdf("Asha", rows, sky)); expect(pdf.startsWith("%PDF-")).toBe(true); expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true); expect(pdf).toContain(NOTE.slice(0, 18));
  });
  it("Journey opens in order, or after three tries, or with the setting", async () => {
    const { isUnlocked, loadProgress, recordTry } = await import("../src/ui/progress");
    const p = loadProgress(); expect([1, 2, 3].map((l) => isUnlocked(p, {}, l))).toEqual([true, false, false]);
    expect(isUnlocked(p, { 1: {} }, 2)).toBe(true); expect(isUnlocked(p, {}, 4, true)).toBe(true);
    recordTry(p, 1); recordTry(p, 1); recordTry(p, 1); expect(isUnlocked(loadProgress(), {}, 2)).toBe(true);
  });
  it("each player on the device has separate settings and controls", async () => {
    const { addPlayer, setActive } = await import("../src/data/profiles"); const { loadSettings, saveSettings } = await import("../src/ui/settings");
    saveSettings({ ...loadSettings(), channel: "voice", textScale: 1.4 }); const two = addPlayer("Ravi <b>"); setActive(two.id);
    expect(two.name).toBe("Ravi b"); expect(loadSettings()).toMatchObject({ channel: "keys", textScale: 1 }); setActive("p1"); expect(loadSettings()).toMatchObject({ channel: "voice", textScale: 1.4 });
  });
});
