/**
 * Pure gameplay simulation (no rendering) — fly → collect → dodge → free a bird → gate → stars.
 * Reads one merged Intent per frame, so it is completely input-channel agnostic.
 */
import { DDA } from "../adapt/dda";
import type { ControlMode } from "../adapt/abilityDiscovery";
import { CORRIDOR, LANES, ROWS, type Entity, type LevelDef, type Power, Spawner } from "./levels";

export type GameMode = "journey" | "free" | "challenge";
export type GameEvent =
  | { type: "collect"; e: Entity; combo: number; points: number; by: 0 | 1 | 2 }
  | { type: "ring"; e: Entity; boosted: boolean; points: number; by: 0 | 1 | 2 }
  | { type: "free"; e: Entity; flock: number; by: 0 | 1 | 2 }
  | { type: "hit"; e: Entity; feathers: number }
  | { type: "miss"; e: Entity }
  /** Passed an obstacle very closely. */
  | { type: "close"; e: Entity; points: number }
  | { type: "power"; e: Entity; power: Power }
  | { type: "shielded"; e: Entity }
  | { type: "avoid"; e: Entity; by: 0 | 1 | 2 }
  | { type: "goal"; goal: "diyas" | "birds" | "rings" }
  | { type: "moment"; title: string }
  | { type: "near" }
  | { type: "boost" }
  | { type: "gust"; dir: number }
  | { type: "lightning" }
  | { type: "tutorial"; text: string }
  | { type: "lane"; lane: number }
  | { type: "complete" }
  | { type: "fail" };

export interface FrameIntent { steer: [number, number]; abs: boolean; absY?: boolean; action: boolean; lane?: number; step?: [number, number]; }

export interface GameStats {
  score: number; diyas: number; diyasTotal: number; rings: number; ringsTotal: number;
  freed: number; cagesTotal: number; hits: number; timeMs: number; reactionMs: number[];
  maxCombo: number;
  boosts: number;
  /** Lamps, rings and cages that went by uncollected. */
  missed: number;
  closeCalls: number;
  powers: number;
  /** Who did what in Kite & Charkhi: P1 steers, P2 works the height and boost. */
  coop: { p1: { items: number; dodges: number }; p2: { items: number; dodges: number; boosts: number } };
}

export interface GameOptions {
  mode: GameMode;
  control: ControlMode;          // full3d | lanes2d | scan | none(keyboard = full3d)
  speedScale: number;            // accessibility game speed 0.5..1.5
  assist: number;                // magnet strength multiplier 0..2
  ddaLocked: boolean;
  coop: boolean;
  grid?: boolean;                // voice: "left/right/up/down" move one lane / one row
  slowmo?: boolean;              // brief slow motion when a bird is freed
}

/** Points multiplier for a streak of diyas. */
export const multiplier = (combo: number) => (combo >= 10 ? 3 : combo >= 5 ? 2 : 1);

export class Game {
  bird = { x: 0, y: CORRIDOR.yMid, z: 0, vx: 0, vy: 0, roll: 0, pitch: 0 };
  target = { x: 0, y: CORRIDOR.yMid };
  entities: Entity[] = [];
  dda: DDA;
  spawner: Spawner;
  stats: GameStats = { score: 0, diyas: 0, diyasTotal: 0, rings: 0, ringsTotal: 0, freed: 0, cagesTotal: 0, hits: 0, timeMs: 0, reactionMs: [], maxCombo: 0, boosts: 0, missed: 0, closeCalls: 0, powers: 0, coop: { p1: { items: 0, dodges: 0 }, p2: { items: 0, dodges: 0, boosts: 0 } } };
  feathers: number;
  flock = 0;
  combo = 0;
  boostT = 0;
  boostCd = 0;
  invuln = 0;
  /** Running power-ups: seconds left, and a shield that waits for the next bump. */
  shield = false; magnetT = 0; doubleT = 0;
  gustX = 0;
  slowFactor = 1;               // rest suggestion slows the game by 15%
  lane = 1;
  state: "playing" | "complete" | "failed" = "playing";
  paused = false;
  events: GameEvent[] = [];
  private tutorialIdx = 0;
  private lastSteer = [0, 0];
  private pendingReact: { since: number; id: number } | null = null;
  private lightningT = 6;
  speed = 0;
  slowmoT = 0;
  outroT = 0;
  inMoment = false;
  private momentSaid = false;
  private nearSaid = false;
  private goalsMet = new Set<string>();
  /** How much each player's own control moved the bird just now (fades over about a second). */
  private push = { x: 0, y: 0 };

  constructor(public level: LevelDef, public opt: GameOptions, d0?: number) {
    this.dda = new DDA(0.7, 0.15, 0.1, d0 ?? (level.id === 1 ? 0.2 : 0.35));
    if (opt.mode === "challenge") { this.dda.d = 0.5; this.dda.locked = true; }
    if (opt.ddaLocked) this.dda.locked = true;
    this.feathers = level.feathers;
    this.spawner = new Spawner(level, { lanes: this.lanesMode, grid: !!opt.grid, scan: opt.control === "scan", endless: this.endless });
    this.spawner.fill(-90, this.dda.params(), this.entities);
    this.recount();
  }

  get lanesMode() { return this.opt.control === "lanes2d" || this.opt.control === "scan"; }
  get noFail() { return this.level.noFail || this.opt.mode === "free"; }
  /** Free Flight has no gate: it ends when the player chooses. */
  get endless() { return this.opt.mode === "free"; }
  get progress() { return this.endless ? 0 : Math.min(1, -this.bird.z / this.level.length); }
  get distance() { return Math.max(0, -this.bird.z); }
  /** Everything needed for the stars, with live counts. */
  objectives(): { id: "diyas" | "birds" | "rings" | "gate"; have: number; need: number; done: boolean }[] {
    if (this.endless) return [];
    const g = this.level.goal, s = this.stats;
    const row = (id: "diyas" | "birds" | "rings", have: number, need: number) => ({ id, have, need, done: have >= need });
    return [
      row("diyas", s.diyas, g.diyas),
      g.birds ? row("birds", s.freed, g.birds) : row("rings", s.rings, g.rings),
      { id: "gate", have: this.state === "complete" ? 1 : 0, need: 1, done: this.state === "complete" },
    ];
  }
  /** Whose input brought the bird here? 0 = nobody in particular (or not co-op). */
  private credit(): 0 | 1 | 2 {
    if (!this.opt.coop || Math.max(this.push.x, this.push.y) < 0.3) return 0;
    return this.push.x >= this.push.y ? 1 : 2;
  }
  private checkGoals() {
    for (const o of this.objectives()) if (o.done && o.id !== "gate" && !this.goalsMet.has(o.id)) { this.goalsMet.add(o.id); this.emit({ type: "goal", goal: o.id }); }
  }
  /** Player ends an endless flight. */
  finish() { if (this.endless && this.state === "playing") { this.paused = false; this.state = "complete"; this.emit({ type: "complete" }); } }
  /** After the gate: the bird glides on by itself while everyone celebrates. */
  coast(dt: number) {
    const b = this.bird;
    this.outroT += dt;
    b.z -= Math.max(5, this.speed * 0.8) * dt;
    b.x += (0 - b.x) * Math.min(1, dt * 1.5); b.y += (CORRIDOR.yMid + 1 - b.y) * Math.min(1, dt * 1.5);
    b.roll *= 0.95; b.pitch *= 0.95;
  }
  get magnet() { return (this.dda.params().magnet * this.opt.assist) + this.flock * 0.35 + (this.magnetT > 0 ? 3 : 0); }
  private get times() { return this.doubleT > 0 ? 2 : 1; }

  private recount() {
    this.stats.diyasTotal = this.entities.filter((e) => e.kind === "diya").length;
    this.stats.ringsTotal = this.entities.filter((e) => e.kind === "ring").length;
    this.stats.cagesTotal = this.entities.filter((e) => e.kind === "cage").length;
  }

  private emit(e: GameEvent) { if (e.type === "miss") this.stats.missed++; this.events.push(e); }
  /** Share of everything the bird passed that was collected, 0..1 (null before anything came by). */
  get accuracy(): number | null { const s = this.stats, got = s.diyas + s.rings + s.freed; return got + s.missed ? got / (got + s.missed) : null; }
  drainEvents() { const ev = this.events; this.events = []; return ev; }

  update(dtSec: number, intent: FrameIntent) {
    if (this.state !== "playing" || this.paused) return;
    this.slowmoT = Math.max(0, this.slowmoT - dtSec);
    const dt = Math.min(dtSec, 0.05) * (this.slowmoT > 0 ? 0.4 : 1);
    const ms = dt * 1000;
    this.stats.timeMs += ms;
    const p = this.dda.params();
    if (this.dda.tick(this.stats.timeMs)) { /* difficulty updated */ }

    // ---- steering ----
    const b = this.bird;
    const [sx, sy] = intent.steer;
    const W = CORRIDOR.xMax, yMid = CORRIDOR.yMid, H = (CORRIDOR.yMax - CORRIDOR.yMin) / 2;
    if (this.opt.control === "scan") {
      if (intent.lane !== undefined) { this.lane = Math.max(0, Math.min(2, intent.lane)); this.emit({ type: "lane", lane: this.lane }); }
      this.target.x = LANES[this.lane];
      this.target.y = yMid;
    } else {
      if (intent.abs) this.target.x = sx * W;
      else this.target.x = Math.max(-W, Math.min(W, this.target.x + sx * 9 * dt));
      if (this.lanesMode) this.target.y = yMid;
      else if (this.opt.grid) this.target.y = Math.max(CORRIDOR.yMin, Math.min(CORRIDOR.yMax, this.target.y + (intent.abs ? 0 : sy * 6 * dt)));
      else if (intent.absY ?? intent.abs) this.target.y = yMid + sy * H;
      else this.target.y = Math.max(CORRIDOR.yMin, Math.min(CORRIDOR.yMax, this.target.y + sy * 6 * dt));
    }
    if (intent.step && this.opt.control !== "scan") {
      // A spoken direction moves exactly one lane / one row, so every word has a clear result.
      const next = (list: number[], v: number, d: number) => { const i = list.reduce((b, x, k) => (Math.abs(x - v) < Math.abs(list[b] - v) ? k : b), 0); return list[Math.max(0, Math.min(list.length - 1, i + d))]; };
      const [dx, dy] = intent.step;
      if (dx) { this.target.x = next(LANES, this.target.x, dx); this.push.x += 1; }
      if (dy && !this.lanesMode) { this.target.y = next(ROWS, this.target.y, dy); this.push.y += 1; }
      if (this.pendingReact) { this.stats.reactionMs.push(this.stats.timeMs - this.pendingReact.since); this.pendingReact = null; }
    }
    // Reaction-time probe: first steering change after an obstacle comes into view.
    const dSteer = Math.abs(sx - this.lastSteer[0]) + Math.abs(sy - this.lastSteer[1]);
    this.lastSteer = [sx, sy];
    if (this.pendingReact && dSteer > 0.25) { this.stats.reactionMs.push(this.stats.timeMs - this.pendingReact.since); this.pendingReact = null; }

    // ---- boost ----
    this.boostCd = Math.max(0, this.boostCd - dt);
    this.boostT = Math.max(0, this.boostT - dt);
    if (intent.action && this.boostCd <= 0 && this.opt.control !== "scan") { this.boostT = 1.2; this.boostCd = 1.6; this.stats.boosts++; if (this.opt.coop) this.stats.coop.p2.boosts++; this.emit({ type: "boost" }); }

    // ---- gusts ----
    this.gustX *= Math.pow(0.2, dt);
    for (const e of this.entities) if (e.kind === "gust" && b.z <= e.z && b.z >= e.z - (e.len ?? 0)) {
      if (!e.done) { e.done = true; this.emit({ type: "gust", dir: Math.sign(e.force ?? 1) }); }
      this.gustX = (e.force ?? 0);
    }

    // ---- motion ----
    const fwd = p.speed * this.opt.speedScale * this.slowFactor * (this.boostT > 0 ? 1.6 : 1) * (this.level.id === 1 ? 0.85 : 1);
    this.speed = fwd;
    const k = this.lanesMode ? 7 : 6;
    const px = b.x, py = b.y;
    b.x += (this.target.x - b.x) * Math.min(1, dt * k) + this.gustX * dt;
    b.y += (this.target.y - b.y) * Math.min(1, dt * k);
    const fade = Math.pow(0.35, dt);
    this.push.x = this.push.x * fade + Math.abs(this.target.x - px) * Math.min(1, dt * k);
    this.push.y = this.push.y * fade + Math.abs(this.target.y - py) * Math.min(1, dt * k);
    b.x = Math.max(-W - 0.5, Math.min(W + 0.5, b.x));
    b.y = Math.max(CORRIDOR.yMin, Math.min(CORRIDOR.yMax, b.y));
    b.vx = (b.x - px) / dt; b.vy = (b.y - py) / dt;
    b.roll = Math.max(-0.9, Math.min(0.9, -b.vx * 0.09));
    b.pitch = Math.max(-0.5, Math.min(0.5, b.vy * 0.08));
    const prevZ = b.z;
    b.z -= fwd * dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.magnetT = Math.max(0, this.magnetT - dt); this.doubleT = Math.max(0, this.doubleT - dt);

    // ---- tutorial / lightning ----
    const tut = this.level.tutorial[this.tutorialIdx];
    if (tut && -b.z >= tut.at) { this.emit({ type: "tutorial", text: tut.text }); this.tutorialIdx++; }
    if (this.level.lightning) { this.lightningT -= dt; if (this.lightningT <= 0) { this.lightningT = 7 + Math.random() * 8; this.emit({ type: "lightning" }); } }

    const D = -b.z, M = this.level.moment;
    this.inMoment = D >= M.from - 12 && D < M.to;
    if (this.inMoment && !this.momentSaid) { this.momentSaid = true; this.emit({ type: "moment", title: M.title }); }
    if (!this.endless && !this.nearSaid && this.progress > 0.85) { this.nearSaid = true; this.emit({ type: "near" }); }

    // ---- spawn ahead & cull ----
    const before = this.entities.length;
    this.spawner.fill(b.z - 90, p, this.entities);
    if (this.entities.length !== before) this.recount2(before);
    this.collide(prevZ);
    if (this.state !== "playing") return;
    this.checkGoals();
    this.entities = this.entities.filter((e) => e.z < b.z + 12 || (e.kind === "gust" && e.z - (e.len ?? 0) < b.z + 12));

    // ---- end conditions ----
    if (!this.endless && -b.z >= this.level.length) {
      this.state = "complete";
      this.stats.score += 100 + this.feathers * 20;
      this.emit({ type: "complete" });
    }
  }

  private recount2(from: number) {
    for (let i = from; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.kind === "diya") this.stats.diyasTotal++;
      else if (e.kind === "ring") this.stats.ringsTotal++;
      else if (e.kind === "cage") this.stats.cagesTotal++;
    }
  }

  private collide(prevZ: number) {
    const b = this.bird;
    const mag = this.magnet;
    for (const e of this.entities) {
      if (e.done) continue;
      const dz = e.z - b.z;
      if ((e.kind === "cloud" || e.kind === "string" || e.kind === "bolt") && !this.pendingReact && dz < 0 && dz > -28) this.pendingReact = { since: this.stats.timeMs, id: e.id };
      const crossed = e.z <= prevZ && e.z >= b.z;  // bird passed the entity's plane this frame
      switch (e.kind) {
        case "diya": {
          const d = Math.hypot(e.x - b.x, e.y - b.y, dz);
          if (d < mag && dz < 0 && dz > -10) { // magnet pull
            const f = 0.12 * (1 - d / mag);
            e.x += (b.x - e.x) * f; e.y += (b.y - e.y) * f;
          }
          if (d < 1.0) {
            e.done = true; this.combo++; this.stats.diyas++; this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
            const points = 10 * multiplier(this.combo) * this.times, by = this.credit();
            this.stats.score += points;
            if (by) this.stats.coop[by === 1 ? "p1" : "p2"].items++;
            this.dda.record(true);
            this.emit({ type: "collect", e, combo: this.combo, points, by });
          } else if (dz > 1.2) { e.done = true; this.combo = 0; this.dda.record(false); this.emit({ type: "miss", e }); }
          break;
        }
        case "ring": {
          if (crossed || (dz > 0 && dz < 0.6)) {
            e.done = true;
            if (Math.hypot(e.x - b.x, e.y - b.y) < 1.35) {
              const boosted = this.boostT > 0;
              const points = (25 + (boosted ? 15 : 0)) * this.times, by = this.credit();
              this.stats.rings++; this.stats.score += points;
              if (by) this.stats.coop[by === 1 ? "p1" : "p2"].items++;
              this.dda.record(true); this.emit({ type: "ring", e, boosted, points, by });
            } else { this.dda.record(false); this.emit({ type: "miss", e }); }
          }
          break;
        }
        case "cage": {
          if (Math.hypot(e.x - b.x, e.y - b.y, dz) < 1.4) {
            e.done = true; this.flock++; this.stats.freed++; this.stats.score += 50;
            if (this.opt.slowmo) this.slowmoT = 0.7;
            const by = this.credit();
            if (by) this.stats.coop[by === 1 ? "p1" : "p2"].items++;
            this.dda.record(true); this.emit({ type: "free", e, flock: this.flock, by });
          } else if (dz > 1.5) { e.done = true; this.emit({ type: "miss", e }); }
          break;
        }
        case "power": {
          if (Math.hypot(e.x - b.x, e.y - b.y, dz) < 1.5) {
            e.done = true; this.stats.powers++;
            if (e.power === "shield") this.shield = true; else if (e.power === "magnet") this.magnetT = 8; else this.doubleT = 10;
            this.emit({ type: "power", e, power: e.power! });
          } else if (dz > 1.5) e.done = true;                    // a gift, not a goal: missing it costs nothing
          break;
        }
        case "cloud": {
          if (Math.hypot(e.x - b.x, e.y - b.y, dz) < 1.5) this.hit(e);
          else if (dz > 1.5) this.avoided(e, Math.hypot(e.x - b.x, e.y - b.y) < 2.4);
          break;
        }
        case "string": {
          if (crossed) {
            e.done = true;
            const lo = Math.min(e.x, e.x2 ?? e.x), hi = Math.max(e.x, e.x2 ?? e.x);
            if (b.x > lo - 0.3 && b.x < hi + 0.3 && Math.abs(b.y - e.y) < 0.5) this.hit(e);
            else { const over = Math.max(lo - b.x, b.x - hi, 0), dy = Math.abs(b.y - e.y); this.avoided(e, (over === 0 && dy < 1.1) || (dy < 0.5 && over < 0.9)); }
          }
          break;
        }
        case "bolt": {
          if (crossed) { if (Math.abs(b.x - e.x) < 1.25) this.hit(e); else this.avoided(e, Math.abs(b.x - e.x) < 1.9); }
          break;
        }
      }
    }
  }

  private avoided(e: Entity, close = false) {
    e.done = true;
    if (close) { const points = 15 * this.times; this.stats.closeCalls++; this.stats.score += points; this.emit({ type: "close", e, points }); }
    const by = this.credit();
    if (by) this.stats.coop[by === 1 ? "p1" : "p2"].dodges++;
    this.dda.record(true); this.emit({ type: "avoid", e, by });
  }

  private hit(e: Entity) {
    e.done = true; e.hit = true;
    if (this.shield && this.invuln <= 0) { this.shield = false; this.invuln = 1; this.emit({ type: "shielded", e }); return; }
    this.combo = 0;
    this.dda.record(false);
    if (this.invuln > 0) return;
    this.stats.hits++;
    this.invuln = 1.5;
    if (!this.noFail) this.feathers--;
    this.emit({ type: "hit", e, feathers: this.feathers });
    if (this.feathers <= 0 && !this.noFail) { this.state = "failed"; this.emit({ type: "fail" }); }
  }

  stars(): number {
    if (this.state !== "complete") return 0;
    return this.objectives().filter((o) => o.done).length;
  }
}
