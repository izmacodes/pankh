/**
 * Four skies: Dawn Fields (tutorial, no fail), Festival City (kite strings + cages),
 * Sankranti Skies (daytime kite festival), Monsoon Storm (wind gusts, lightning with a
 * photosensitivity-safe option, finale).
 * The Spawner generates the track in 40-unit chunks just ahead of the bird using the *current*
 * difficulty, so the dynamic difficulty controller shapes the level as you play.
 */
import type { DDAParams } from "../adapt/dda";
import { Rng } from "./rng";

export type ThemeId = "dawn" | "festival" | "sankranti" | "monsoon";
export interface LevelDef {
  id: number;
  name: string;
  subtitle: string;
  theme: ThemeId;
  length: number;
  noFail: boolean;
  feathers: number;
  strings: boolean;
  cages: boolean;
  gusts: boolean;
  lightning: boolean;
  tutorial: { at: number; text: string }[];
  seed: number;
  /** One star each: reach the gate · collect `diyas` · free `birds` (or fly `rings` where no birds are caged). */
  goal: { diyas: number; birds: number; rings: number };
  /** The sky's signature moment, between two distances. */
  moment: { kind: "ribbon" | "slalom" | "escort" | "lightning"; title: string; from: number; to: number };
}

export const LEVELS: LevelDef[] = [
  {
    id: 1, name: "Dawn Fields", subtitle: "Learn to fly — you can't fail here", theme: "dawn", length: 620, noFail: true, feathers: 3,
    strings: false, cages: false, gusts: false, lightning: false, seed: 101,
    goal: { diyas: 25, birds: 0, rings: 3 }, moment: { kind: "ribbon", title: "Sunrise ribbon", from: 420, to: 520 },
    tutorial: [
      { at: 10, text: "Steer toward the glowing diyas to collect them" },
      { at: 150, text: "Fly through the wind rings — boost inside them for bonus points" },
      { at: 330, text: "Storm clouds ahead — steer around them" },
      { at: 560, text: "Reach the lantern gate!" },
    ],
  },
  {
    id: 2, name: "Festival City", subtitle: "Rooftops, kite strings and caged birds", theme: "festival", length: 760, noFail: false, feathers: 3,
    strings: true, cages: true, gusts: false, lightning: false, seed: 202,
    goal: { diyas: 30, birds: 3, rings: 0 }, moment: { kind: "slalom", title: "Kite-string slalom", from: 420, to: 540 },
    tutorial: [
      { at: 15, text: "Free the caged birds — they join your flock and pull diyas closer" },
      { at: 120, text: "Watch for kite strings — fly through the gap" },
    ],
  },
  {
    id: 3, name: "Sankranti Skies", subtitle: "The kite festival — fly with friendly kites", theme: "sankranti", length: 800, noFail: false, feathers: 4,
    strings: true, cages: true, gusts: false, lightning: false, seed: 404,
    goal: { diyas: 30, birds: 3, rings: 0 }, moment: { kind: "escort", title: "Friendly-kite escort", from: 420, to: 580 },
    tutorial: [{ at: 15, text: "Friendly kites fill the sky — follow their trail of diyas" }],
  },
  {
    id: 4, name: "Monsoon Storm", subtitle: "Wind gusts and lightning — the grand finale", theme: "monsoon", length: 880, noFail: false, feathers: 4,
    strings: true, cages: true, gusts: true, lightning: true, seed: 303,
    goal: { diyas: 40, birds: 4, rings: 0 }, moment: { kind: "lightning", title: "Lightning lanes", from: 660, to: 820 },
    tutorial: [{ at: 15, text: "Wind gusts push you sideways — lean against them" }],
  },
];

export type EntityKind = "diya" | "ring" | "cage" | "cloud" | "string" | "gust" | "bolt" | "power";
export type Power = "shield" | "magnet" | "double";
export interface Entity {
  id: number;
  kind: EntityKind;
  x: number; y: number; z: number;
  x2?: number;          // kite string: segment end x
  force?: number;       // gust: lateral push
  len?: number;         // gust: z length
  power?: Power;
  done: boolean;        // collected / passed / hit
  hit?: boolean;
  view?: unknown;       // renderer handle
  bornT?: number;
}

export const CORRIDOR = { xMax: 6, yMin: -1.5, yMax: 4.5, yMid: 1.2 };
export const LANES = [-3.4, 0, 3.4];
/** Height rows used when flying by voice ("up" / "down" move one row). */
export const ROWS = [-0.6, 1.2, 3.0];
export const CHUNK = 40;

export interface TrackOptions {
  lanes: boolean;      // everything sits in three lanes at one height
  grid?: boolean;      // three lanes × three rows (voice)
  scan?: boolean;      // lanes are picked one at a time, so leave more room between decisions
  endless?: boolean;   // Free Flight: no gate
}

export class Spawner {
  private rng: Rng;
  private nextZ = -20;
  private nextId = 1;
  private lastCage = 0;
  /** Power-ups use their own random numbers, so the rest of the track is the same as before. */
  private powerRng: Rng; private nextPower = 110;
  private side = 0;
  readonly lanes: boolean;
  constructor(public level: LevelDef, public opt: TrackOptions) { this.rng = new Rng(level.seed); this.powerRng = new Rng(level.seed + 7); this.lanes = opt.lanes; }

  /** Fill entities down to `untilZ` (negative). */
  fill(untilZ: number, p: DDAParams, out: Entity[]) {
    const endZ = this.opt.endless ? -Infinity : -this.level.length + 25;
    while (this.nextZ > untilZ && this.nextZ > endZ) {
      this.chunk(this.nextZ, p, out);
      this.power(this.nextZ, out);
      this.nextZ -= CHUNK;
    }
  }

  /** One lantern with a gift about every 170 units, never inside an obstacle. */
  private power(z0: number, out: Entity[]) {
    const dist = -z0; if (dist < this.nextPower) return;
    const r = this.powerRng, z = z0 - 37, free = (x: number, y: number) => !out.some((e) => Math.abs(e.z - z) < 4 && (e.kind === "string" ? Math.abs(e.y - y) < 1.2 : (e.kind === "cloud" || e.kind === "bolt") && Math.hypot(e.x - x, e.kind === "bolt" ? 0 : e.y - y) < 2.4));
    for (let k = 0; k < 8; k++) {
      const x = this.lanes || this.opt.grid ? r.pick(LANES) : r.range(-4, 4), y = this.lanes ? CORRIDOR.yMid : this.opt.grid ? r.pick(ROWS) : r.range(0, 2.6);
      if (free(x, y)) { this.add(out, { kind: "power", power: r.pick(["shield", "magnet", "double"] as Power[]), x, y, z }); this.nextPower = dist + 170; return; }
    }
  }

  private add(out: Entity[], e: Omit<Entity, "id" | "done">) { out.push({ ...e, id: this.nextId++, done: false }); }

  private pos(): [number, number] {
    const r = this.rng;
    if (this.lanes) return [r.pick(LANES), CORRIDOR.yMid];
    if (this.opt.grid) return [r.pick(LANES), r.pick(ROWS)];
    return [r.range(-CORRIDOR.xMax + 1, CORRIDOR.xMax - 1), r.range(CORRIDOR.yMin + 0.8, CORRIDOR.yMax - 0.8)];
  }

  private chunk(z0: number, p: DDAParams, out: Entity[]) {
    const r = this.rng, L = this.level, dist = -z0;
    const tutorial = L.id === 1;
    if (dist + 10 >= L.moment.from && dist + 10 < L.moment.to) { this.momentChunk(z0, dist, out); return; }
    // Phase gating for the tutorial level.
    const allowRings = !tutorial || dist > 140;
    const allowObstacles = !tutorial || dist > 320;

    // 1) Diya trail (always): an arc of 4–6 lamps.
    const [sx, sy] = this.pos();
    const [ex, ey] = this.pos();
    const n = r.int(4, 6);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const x = this.lanes || this.opt.grid ? (t < 0.5 ? sx : ex) : sx + (ex - sx) * t;
      const y = this.lanes ? CORRIDOR.yMid : this.opt.grid ? (t < 0.5 ? sy : ey) : sy + (ey - sy) * t + Math.sin(t * Math.PI) * 0.6;
      this.add(out, { kind: "diya", x, y, z: z0 - 4 - t * 16 });
    }

    // 2) Ring.
    if (allowRings && r.chance(0.55)) { const [x, y] = this.pos(); this.add(out, { kind: "ring", x, y, z: z0 - 24 }); }

    // 3) Obstacles, scaled by density; walls always leave a gap ≥ gap·1.6.
    if (allowObstacles) {
      const count = Math.max(1, Math.round(p.density * (tutorial ? 0.6 : 1.4) + r.range(-0.3, 0.3)));
      for (let k = 0; k < count; k++) {
        const z = z0 - 10 - k * (CHUNK / (count + 0.5)) - r.range(0, 4);
        if (L.strings && r.chance(0.35)) this.kiteString(out, z, p);
        else this.cloudWall(out, z, p);
      }
    }

    // 4) Caged bird every ~140 units.
    if (L.cages && dist - this.lastCage > 140 && dist > 40) {
      this.lastCage = dist;
      const [x, y] = this.pos();
      this.add(out, { kind: "cage", x, y, z: z0 - 30 });
    }

    // 5) Wind gusts.
    if (L.gusts && dist > 60 && r.chance(0.4)) {
      this.add(out, { kind: "gust", x: 0, y: 0, z: z0 - 5, len: 18, force: r.pick([-1, 1]) * (2.2 + 2 * (1 - p.magnet / 2.5)) });
    }
  }

  /** Signature moments: a recognisable set piece per sky, always with a clear way through. */
  private momentChunk(z0: number, dist: number, out: Entity[]) {
    const L = this.level, kind = L.moment.kind, mid = CORRIDOR.yMid;
    const steps = this.opt.scan ? 1 : this.lanes || this.opt.grid ? 2 : 3;
    const gap = CHUNK / steps;
    if (kind === "ribbon" || kind === "escort") {
      // A weaving trail of lamps with rings on it and nothing to dodge.
      const n = kind === "escort" ? 9 : 6;
      for (let i = 0; i < n; i++) {
        const d = dist + (i * CHUNK) / n;
        const lane = this.lanes || this.opt.grid;
        const x = lane ? LANES[this.side % 3] : Math.sin(d / 14) * 3.6;
        const y = lane ? mid : mid + Math.cos(d / 11) * 1.2;
        const ring = kind === "ribbon" ? i % 2 === 1 : i === 4;
        if (ring) this.add(out, { kind: "ring", x, y, z: z0 - (i * CHUNK) / n });
        this.add(out, { kind: "diya", x, y, z: z0 - (i * CHUNK) / n - 1.5 });
      }
      this.side++;
    } else {
      for (let k = 0; k < steps; k++) {
        const z = z0 - 8 - k * gap, free = this.side++ % 2 === 0 ? 0 : 2;       // open left, open right, open left…
        if (kind === "slalom") for (const y of this.lanes ? [mid] : ROWS) this.stringLeaving(out, free, y, z);
        else LANES.forEach((x, i) => { if (i !== free) this.add(out, { kind: "bolt", x, y: mid, z }); });
        for (let i = 0; i < 2; i++) this.add(out, { kind: "diya", x: LANES[free], y: mid, z: z + 3 - i * 4 });
      }
    }
    if (L.cages && dist - this.lastCage > 140) {
      this.lastCage = dist;
      const lamp = [...out].reverse().find((e) => e.kind === "diya")!;
      this.add(out, { kind: "cage", x: lamp.x, y: lamp.y, z: lamp.z - 3 });
    }
  }

  /** A kite string that blocks two lanes and leaves the outer lane `free` open. */
  private stringLeaving(out: Entity[], free: number, y: number, z: number) {
    const left = free === 0 ? LANES[1] - 1.7 : -CORRIDOR.xMax - 1, right = free === 2 ? LANES[1] + 1.7 : CORRIDOR.xMax + 1;
    this.add(out, { kind: "string", x: left, x2: right, y, z });
  }

  private cloudWall(out: Entity[], z: number, p: DDAParams) {
    const r = this.rng;
    if (this.lanes) {
      const free = r.int(0, 2);
      LANES.forEach((x, i) => { if (i !== free && r.chance(0.75)) this.add(out, { kind: "cloud", x, y: CORRIDOR.yMid, z }); });
      return;
    }
    if (this.opt.grid) {
      const free = r.int(0, 2);
      LANES.forEach((x, i) => { if (i !== free && r.chance(0.6)) this.add(out, { kind: "cloud", x, y: r.pick(ROWS), z }); });
      return;
    }
    const gap = p.gap * 1.6;
    const gx = r.range(-CORRIDOR.xMax + gap / 2, CORRIDOR.xMax - gap / 2);
    const gy = r.range(CORRIDOR.yMin + 1, CORRIDOR.yMax - 1);
    const n = r.int(1, 3);
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, tries = 0;
      do { x = r.range(-CORRIDOR.xMax, CORRIDOR.xMax); y = r.range(CORRIDOR.yMin + 0.5, CORRIDOR.yMax - 0.5); tries++; }
      while (Math.hypot(x - gx, y - gy) < gap && tries < 12);
      if (tries < 12) this.add(out, { kind: "cloud", x, y, z: z + r.range(-1.5, 1.5) });
    }
  }

  private kiteString(out: Entity[], z: number, p: DDAParams) {
    const r = this.rng;
    if (this.lanes) {
      const free = r.int(0, 2);
      if (free === 1) { this.add(out, { kind: "string", x: -CORRIDOR.xMax - 1, x2: -1.7, y: CORRIDOR.yMid, z }); this.add(out, { kind: "string", x: 1.7, x2: CORRIDOR.xMax + 1, y: CORRIDOR.yMid, z }); }
      else this.stringLeaving(out, free, CORRIDOR.yMid, z);
      return;
    }
    const gap = p.gap * 1.8;
    const y = r.range(CORRIDOR.yMin + 0.8, CORRIDOR.yMax - 0.8);
    const gx = r.range(-CORRIDOR.xMax + gap, CORRIDOR.xMax - gap);
    this.add(out, { kind: "string", x: -CORRIDOR.xMax - 1, x2: gx - gap / 2, y, z });
    this.add(out, { kind: "string", x: gx + gap / 2, x2: CORRIDOR.xMax + 1, y, z });
  }
}
