/**
 * Pure gameplay simulation (no rendering) — fly → collect → dodge → free a bird → gate → stars.
 * Reads one merged Intent per frame, so it is completely input-channel agnostic.
 */
import { DDA } from "../adapt/dda";
import type { ControlMode } from "../adapt/abilityDiscovery";
import { CORRIDOR, LANES, type Entity, type LevelDef, Spawner } from "./levels";

export type GameMode = "journey" | "free" | "challenge";
export type GameEvent =
  | { type: "collect"; e: Entity; combo: number }
  | { type: "ring"; e: Entity; boosted: boolean }
  | { type: "free"; e: Entity; flock: number }
  | { type: "hit"; e: Entity; feathers: number }
  | { type: "miss"; e: Entity }
  | { type: "avoid"; e: Entity }
  | { type: "boost" }
  | { type: "gust"; dir: number }
  | { type: "lightning" }
  | { type: "tutorial"; text: string }
  | { type: "lane"; lane: number }
  | { type: "complete" }
  | { type: "fail" };

export interface FrameIntent { steer: [number, number]; abs: boolean; absY?: boolean; action: boolean; lane?: number; }

export interface GameStats {
  score: number; diyas: number; diyasTotal: number; rings: number; ringsTotal: number;
  freed: number; cagesTotal: number; hits: number; timeMs: number; reactionMs: number[];
  maxCombo: number;
}

export interface GameOptions {
  mode: GameMode;
  control: ControlMode;          // full3d | lanes2d | scan | none(keyboard = full3d)
  speedScale: number;            // accessibility game speed 0.5..1.5
  assist: number;                // magnet strength multiplier 0..2
  ddaLocked: boolean;
  coop: boolean;
}

export class Game {
  bird = { x: 0, y: CORRIDOR.yMid, z: 0, vx: 0, vy: 0, roll: 0, pitch: 0 };
  target = { x: 0, y: CORRIDOR.yMid };
  entities: Entity[] = [];
  dda: DDA;
  spawner: Spawner;
  stats: GameStats = { score: 0, diyas: 0, diyasTotal: 0, rings: 0, ringsTotal: 0, freed: 0, cagesTotal: 0, hits: 0, timeMs: 0, reactionMs: [], maxCombo: 0 };
  feathers: number;
  flock = 0;
  combo = 0;
  boostT = 0;
  boostCd = 0;
  invuln = 0;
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

  constructor(public level: LevelDef, public opt: GameOptions, d0?: number) {
    this.dda = new DDA(0.7, 0.15, 0.1, d0 ?? (level.id === 1 ? 0.2 : 0.35));
    if (opt.mode === "challenge") { this.dda.d = 0.5; this.dda.locked = true; }
    if (opt.ddaLocked) this.dda.locked = true;
    this.feathers = level.feathers;
    this.spawner = new Spawner(level, this.lanesMode);
    this.spawner.fill(-90, this.dda.params(), this.entities);
    this.recount();
  }

  get lanesMode() { return this.opt.control === "lanes2d" || this.opt.control === "scan"; }
  get noFail() { return this.level.noFail || this.opt.mode === "free"; }
  get progress() { return Math.min(1, -this.bird.z / this.level.length); }
  get magnet() { return (this.dda.params().magnet * this.opt.assist) + this.flock * 0.35; }

  private recount() {
    this.stats.diyasTotal = this.entities.filter((e) => e.kind === "diya").length;
    this.stats.ringsTotal = this.entities.filter((e) => e.kind === "ring").length;
    this.stats.cagesTotal = this.entities.filter((e) => e.kind === "cage").length;
  }

  private emit(e: GameEvent) { this.events.push(e); }
  drainEvents() { const ev = this.events; this.events = []; return ev; }

  update(dtSec: number, intent: FrameIntent) {
    if (this.state !== "playing" || this.paused) return;
    const dt = Math.min(dtSec, 0.05);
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
      else if (intent.absY ?? intent.abs) this.target.y = yMid + sy * H;
      else this.target.y = Math.max(CORRIDOR.yMin, Math.min(CORRIDOR.yMax, this.target.y + sy * 6 * dt));
    }
    // Reaction-time probe: first steering change after an obstacle comes into view.
    const dSteer = Math.abs(sx - this.lastSteer[0]) + Math.abs(sy - this.lastSteer[1]);
    this.lastSteer = [sx, sy];
    if (this.pendingReact && dSteer > 0.25) { this.stats.reactionMs.push(this.stats.timeMs - this.pendingReact.since); this.pendingReact = null; }

    // ---- boost ----
    this.boostCd = Math.max(0, this.boostCd - dt);
    this.boostT = Math.max(0, this.boostT - dt);
    if (intent.action && this.boostCd <= 0 && this.opt.control !== "scan") { this.boostT = 1.2; this.boostCd = 1.6; this.emit({ type: "boost" }); }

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
    b.x = Math.max(-W - 0.5, Math.min(W + 0.5, b.x));
    b.y = Math.max(CORRIDOR.yMin, Math.min(CORRIDOR.yMax, b.y));
    b.vx = (b.x - px) / dt; b.vy = (b.y - py) / dt;
    b.roll = Math.max(-0.9, Math.min(0.9, -b.vx * 0.09));
    b.pitch = Math.max(-0.5, Math.min(0.5, b.vy * 0.08));
    const prevZ = b.z;
    b.z -= fwd * dt;
    this.invuln = Math.max(0, this.invuln - dt);

    // ---- tutorial / lightning ----
    const tut = this.level.tutorial[this.tutorialIdx];
    if (tut && -b.z >= tut.at) { this.emit({ type: "tutorial", text: tut.text }); this.tutorialIdx++; }
    if (this.level.lightning) { this.lightningT -= dt; if (this.lightningT <= 0) { this.lightningT = 7 + Math.random() * 8; this.emit({ type: "lightning" }); } }

    // ---- spawn ahead & cull ----
    const before = this.entities.length;
    this.spawner.fill(b.z - 90, p, this.entities);
    if (this.entities.length !== before) this.recount2(before);
    this.collide(prevZ);
    this.entities = this.entities.filter((e) => e.z < b.z + 12 || (e.kind === "gust" && e.z - (e.len ?? 0) < b.z + 12));

    // ---- end conditions ----
    if (-b.z >= this.level.length) {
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
      if ((e.kind === "cloud" || e.kind === "string") && !this.pendingReact && dz < 0 && dz > -28) this.pendingReact = { since: this.stats.timeMs, id: e.id };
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
            this.stats.score += 10 + Math.min(10, this.combo);
            this.dda.record(true);
            this.emit({ type: "collect", e, combo: this.combo });
          } else if (dz > 1.2) { e.done = true; this.combo = 0; this.dda.record(false); this.emit({ type: "miss", e }); }
          break;
        }
        case "ring": {
          if (crossed || (dz > 0 && dz < 0.6)) {
            e.done = true;
            if (Math.hypot(e.x - b.x, e.y - b.y) < 1.35) {
              const boosted = this.boostT > 0;
              this.stats.rings++; this.stats.score += 25 + (boosted ? 15 : 0);
              this.dda.record(true); this.emit({ type: "ring", e, boosted });
            } else { this.dda.record(false); this.emit({ type: "miss", e }); }
          }
          break;
        }
        case "cage": {
          if (Math.hypot(e.x - b.x, e.y - b.y, dz) < 1.4) {
            e.done = true; this.flock++; this.stats.freed++; this.stats.score += 50;
            this.dda.record(true); this.emit({ type: "free", e, flock: this.flock });
          } else if (dz > 1.5) { e.done = true; this.emit({ type: "miss", e }); }
          break;
        }
        case "cloud": {
          if (Math.hypot(e.x - b.x, e.y - b.y, dz) < 1.5) this.hit(e);
          else if (dz > 1.5) { e.done = true; this.dda.record(true); this.emit({ type: "avoid", e }); }
          break;
        }
        case "string": {
          if (crossed) {
            e.done = true;
            const lo = Math.min(e.x, e.x2 ?? e.x), hi = Math.max(e.x, e.x2 ?? e.x);
            if (b.x > lo - 0.3 && b.x < hi + 0.3 && Math.abs(b.y - e.y) < 0.5) this.hit(e);
            else { this.dda.record(true); this.emit({ type: "avoid", e }); }
          }
          break;
        }
      }
    }
  }

  private hit(e: Entity) {
    e.done = true; e.hit = true;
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
    const ratio = this.stats.diyasTotal ? this.stats.diyas / this.stats.diyasTotal : 1;
    const cagesOk = this.stats.cagesTotal === 0 || this.stats.freed >= this.stats.cagesTotal;
    if (ratio >= 0.8 && cagesOk) return 3;
    if (ratio >= 0.5) return 2;
    return 1;
  }
}
