import { describe, expect, it } from "vitest";
import { IntentBus, type Intent, type Provider } from "../src/input/intentBus";
import { Game } from "../src/core/game";
import { LEVELS, LANES } from "../src/core/levels";

class Fake implements Provider {
  cb: (i: Intent) => void = () => {};
  constructor(public name: string, public player: 1 | 2 = 1) {}
  start() {} stop() {}
  onIntent(cb: (i: Intent) => void) { this.cb = cb; }
  send(i: Partial<Intent>) { this.cb({ steer: [0, 0], abs: false, action: false, conf: 0.5, src: this.name, ...i }); }
}

describe("IntentBus", () => {
  it("most confident live steer wins; stale intents ignored after 250 ms", () => {
    const bus = new IntentBus(); const a = new Fake("a"), b = new Fake("b");
    bus.add(a); bus.add(b);
    bus.publish({ steer: [0.5, 0], abs: true, action: false, conf: 0.9, src: "a" }, 1000);
    bus.publish({ steer: [-1, 0], abs: false, action: false, conf: 0.4, src: "b" }, 1000);
    expect(bus.read(1100).steer[0]).toBe(0.5);
    expect(bus.read(1300).src).toBe("none");
  });
  it("latches one-frame actions until read, OR-ed across providers", () => {
    const bus = new IntentBus();
    bus.publish({ steer: [0, 0], abs: false, action: true, conf: 1, src: "switch" }, 0);
    bus.publish({ steer: [0, 0], abs: false, action: false, conf: 1, src: "switch" }, 10);
    expect(bus.read(20).action).toBe(true);
    expect(bus.read(30).action).toBe(false);
  });
  it("co-op: P1 steers X, P2 owns height and boost", () => {
    const bus = new IntentBus(); bus.coop = true;
    bus.publish({ steer: [0.8, 0.9], abs: true, action: true, conf: 1, src: "face", player: 1 }, 0);
    bus.publish({ steer: [-0.7, -0.5], abs: false, action: false, conf: 1, src: "keys", player: 2 }, 0);
    let r = bus.read(10);
    expect(r.steer).toEqual([0.8, -0.5]);
    expect(r.action).toBe(false); // P1's action is not boost in co-op
    bus.publish({ steer: [0, 0], abs: false, action: true, conf: 1, src: "keys", player: 2 }, 20);
    r = bus.read(30); expect(r.action).toBe(true);
  });
});

/** Bot pilot: steers (absolute) toward the nearest upcoming diya, away from clouds. */
function botPlay(levelIdx: number, control: "full3d" | "scan", skill = 1) {
  const g = new Game(LEVELS[levelIdx], { mode: "journey", control, speedScale: 1, assist: 1, ddaLocked: false, coop: false });
  let t = 0;
  while (g.state === "playing" && t < 400) {
    const b = g.bird;
    const ahead = g.entities.filter((e) => !e.done && e.z < b.z && e.z > b.z - 25);
    const cloud = ahead.find((e) => e.kind === "cloud" && Math.hypot(e.x - b.x, e.y - b.y) < 2.4 && e.z > b.z - 12);
    const diya = ahead.filter((e) => e.kind === "diya" || e.kind === "cage").sort((a, c) => c.z - a.z)[0];
    let tx = diya ? diya.x : 0, ty = diya ? diya.y : 1.2;
    if (cloud) { tx = cloud.x > b.x ? cloud.x - 3.2 : cloud.x + 3.2; ty = cloud.y; }
    const str = ahead.find((e) => e.kind === "string" && e.z > b.z - 14 && tx > Math.min(e.x, e.x2!) - 0.6 && tx < Math.max(e.x, e.x2!) + 0.6 && Math.abs(ty - e.y) < 1.2);
    if (str) ty = str.y > 1.2 ? str.y - 1.6 : str.y + 1.6;
    if (skill < 1) { tx += (Math.sin(t * 3) * (1 - skill)) * 6; }
    let lane: number | undefined;
    if (control === "scan") { lane = LANES.map((x, i) => [Math.abs(x - tx), i]).sort((a, c) => a[0] - c[0])[0][1]; }
    g.update(1 / 60, { steer: [Math.max(-1, Math.min(1, tx / 6)), Math.max(-1, Math.min(1, (ty - 1.2) / 3))], abs: true, action: false, lane });
    g.drainEvents();
    t += 1 / 60;
  }
  return g;
}

describe("Game simulation", () => {
  it("Level 1 (no-fail tutorial) can be completed and collects diyas", () => {
    const g = botPlay(0, "full3d");
    expect(g.state).toBe("complete");
    expect(g.stats.diyas).toBeGreaterThan(g.stats.diyasTotal * 0.5);
    expect(g.stars()).toBeGreaterThanOrEqual(2);
  });
  it("Level 1 completes in one-switch scanning (lanes) mode", () => {
    const g = botPlay(0, "scan");
    expect(g.state).toBe("complete");
  });
  it("Levels 2, 3 and 4 are completable by a good pilot", () => {
    for (const i of [1, 2, 3]) { const g = botPlay(i, "full3d"); expect(g.state).toBe("complete"); }
  });
  it("cages free birds that join the flock", () => {
    const g = botPlay(1, "full3d");
    expect(g.stats.freed).toBeGreaterThan(0);
    expect(g.flock).toBe(g.stats.freed);
  });
  it("is deterministic per seed (fair leaderboards)", () => {
    const a = botPlay(1, "full3d"), b = botPlay(1, "full3d");
    expect(a.stats.diyasTotal).toBe(b.stats.diyasTotal);
  });
});
