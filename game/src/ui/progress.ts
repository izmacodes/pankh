/**
 * Sticker book (achievements) and bird customisation — small, frequent rewards that celebrate
 * effort, not just skill. Stored only on this device.
 */
import { keyFor } from "../data/profiles";
import type { Ghost } from "../core/ghost";

export interface Sticker { id: string; name: string; desc: string; icon: string; color: string; }

export const STICKERS: Sticker[] = [
  { id: "discovery", name: "I know my moves", desc: "Finished Ability Discovery", icon: "spark", color: "#ffd166" },
  { id: "first", name: "First flight", desc: "Finished any sky", icon: "bird", color: "#5ce1e6" },
  { id: "lamp50", name: "Lamp lighter", desc: "Collected 50 diyas", icon: "diya", color: "#ffb347" },
  { id: "lamp250", name: "Festival of lights", desc: "Collected 250 diyas", icon: "diya", color: "#ff8a3d" },
  { id: "friend", name: "Bird friend", desc: "Freed a caged bird", icon: "bird", color: "#8fd3f4" },
  { id: "flock", name: "Flock leader", desc: "Freed 10 birds in total", icon: "people", color: "#2ec4b6" },
  { id: "combo10", name: "Smooth glider", desc: "Collected 10 diyas in a row", icon: "feather", color: "#ff8fab" },
  { id: "light", name: "Feather-light", desc: "Finished Festival City or later without a bump", icon: "feather", color: "#c9c4e8" },
  { id: "stars3", name: "Star flyer", desc: "Earned 3 stars", icon: "star", color: "#ffd166" },
  { id: "kites", name: "Kite friend", desc: "Finished Sankranti Skies", icon: "kite", color: "#ff5f8a" },
  { id: "storm", name: "Storm rider", desc: "Finished Monsoon Storm", icon: "bolt", color: "#5ce1e6" },
  { id: "explorer", name: "Sky explorer", desc: "Finished all four skies", icon: "map", color: "#8c5cf6" },
  { id: "team", name: "Kite & Charkhi", desc: "Finished a co-op flight", icon: "people", color: "#e08a1e" },
  { id: "calm", name: "Peaceful skies", desc: "Flew 5 minutes in Free Flight", icon: "relax", color: "#9fe5b9" },
  { id: "daily", name: "Today's flyer", desc: "Finished a daily challenge", icon: "star", color: "#ffd166" },
  { id: "streak3", name: "Three-day streak", desc: "Finished the daily challenge three days in a row", icon: "trophy", color: "#ff8a3d" },
];

export interface Progress {
  diyas: number; freed: number; levelsDone: number[]; freeFlightMs: number;
  stickers: Record<string, number>;   // id → unlocked timestamp
  tries?: Record<number, number>;     // flights started per sky
  daily?: { last: string; streak: number; total: number };
}

const KEY = "pankh.progress.v1";
export function loadProgress(): Progress {
  try { return { diyas: 0, freed: 0, levelsDone: [], freeFlightMs: 0, stickers: {}, ...JSON.parse(localStorage.getItem(keyFor(KEY)) ?? "{}") }; }
  catch { return { diyas: 0, freed: 0, levelsDone: [], freeFlightMs: 0, stickers: {} }; }
}
export function saveProgress(p: Progress) { localStorage.setItem(keyFor(KEY), JSON.stringify(p)); }

/** Unlocks a sticker; returns it if it is new. */
export function unlock(p: Progress, id: string): Sticker | null {
  if (p.stickers[id]) return null;
  p.stickers[id] = Date.now();
  saveProgress(p);
  return STICKERS.find((s) => s.id === id) ?? null;
}

export interface RunSummary {
  levelId: number; completed: boolean; stars: number; diyas: number; freed: number; hits: number;
  maxCombo: number; mode: string; coop: boolean; timeMs: number; daily?: boolean;
}

/** Best result per sky. */
const BEST = "pankh.best.v1";
export function loadBest(): Record<number, { stars: number; score: number }> { try { return JSON.parse(localStorage.getItem(keyFor(BEST)) ?? "{}"); } catch { return {}; } }
export function saveBest(level: number, stars: number, score: number) {
  const b = loadBest(), cur = b[level] ?? { stars: 0, score: 0 };
  b[level] = { stars: Math.max(cur.stars, stars), score: Math.max(cur.score, score) };
  localStorage.setItem(keyFor(BEST), JSON.stringify(b));
}

/** A Journey sky opens when the one before it is finished — or tried three times, so nobody gets stuck. */
export function isUnlocked(p: Progress, best: Record<number, unknown>, levelId: number, unlockAll = false): boolean {
  if (unlockAll || levelId <= 1) return true;
  const prev = levelId - 1;
  return p.levelsDone.includes(prev) || !!best[prev] || (p.tries?.[prev] ?? 0) >= 3 || p.levelsDone.includes(levelId) || !!best[levelId];
}
export function recordTry(p: Progress, levelId: number) { p.tries = { ...p.tries, [levelId]: (p.tries?.[levelId] ?? 0) + 1 }; saveProgress(p); }

/** Applies a finished flight to the totals; returns the stickers newly earned. */
export function recordRun(p: Progress, r: RunSummary, levelCount = 4): Sticker[] {
  p.diyas += r.diyas; p.freed += r.freed;
  if (r.mode === "free") p.freeFlightMs += r.timeMs;
  if (r.completed && !r.daily && !p.levelsDone.includes(r.levelId)) p.levelsDone.push(r.levelId);
  saveProgress(p);
  const got: (Sticker | null)[] = [];
  const u = (id: string, cond: boolean) => { if (cond) got.push(unlock(p, id)); };
  u("first", r.completed);
  u("lamp50", p.diyas >= 50);
  u("lamp250", p.diyas >= 250);
  u("friend", r.freed > 0);
  u("flock", p.freed >= 10);
  u("combo10", r.maxCombo >= 10);
  u("light", r.completed && r.levelId >= 2 && r.hits === 0);
  u("stars3", r.stars >= 3);
  u("kites", r.completed && r.levelId === 3);
  u("storm", r.completed && r.levelId === 4);
  u("explorer", p.levelsDone.length >= levelCount);
  u("team", r.completed && r.coop);
  u("daily", !!r.daily && r.completed);
  u("streak3", (p.daily?.streak ?? 0) >= 3);
  u("calm", p.freeFlightMs >= 5 * 60000);
  return got.filter((s): s is Sticker => !!s);
}

/** The path of the player's best flight, for the ghost bird. */
const GHOST = "pankh.ghost.v1";
export function loadGhost(level: number): Ghost | null { try { return JSON.parse(localStorage.getItem(`${keyFor(GHOST)}.${level}`) ?? "null"); } catch { return null; } }
export function saveGhost(level: number, g: Ghost) { try { localStorage.setItem(`${keyFor(GHOST)}.${level}`, JSON.stringify(g)); } catch { /* storage full: fly without a ghost */ } }

/** Bird colour palettes: body, wings, crest. Some are rewards. */
export const BIRD_PALETTES: { name: string; colors: [number, number, number]; need?: { stars?: number; daily?: number } }[] = [
  { name: "Saffron", colors: [0xe08a1e, 0xd6336c, 0x232069] },
  { name: "Peacock", colors: [0x1e9e9a, 0x2f6fde, 0x0b5d1e] },
  { name: "Rose", colors: [0xff8fab, 0xffd166, 0x7a1f4b] },
  { name: "Mango", colors: [0xffc93c, 0x5fb34a, 0x8a4b0f] },
  { name: "Night sky", colors: [0x2f2b85, 0xc9c4e8, 0xffd166] },
  { name: "Parrot", colors: [0x3cb44b, 0xe6194b, 0xffe119] },
  { name: "Golden lantern", colors: [0xffc93c, 0xe08a1e, 0x8a2b0f], need: { stars: 6 } },
  { name: "Festival", colors: [0x8c5cf6, 0xff5f8a, 0x5ce1e6], need: { daily: 3 } },
];
/** What is still missing for a reward palette, or "" when it is open. */
export function paletteLocked(i: number, unlockAll = false): string {
  const need = BIRD_PALETTES[i]?.need; if (!need || unlockAll) return "";
  const stars = Object.values(loadBest()).reduce((a, b) => a + b.stars, 0), days = loadProgress().daily?.total ?? 0;
  if (need.stars && stars < need.stars) return `${stars} of ${need.stars} stars`;
  if (need.daily && days < need.daily) return `${days} of ${need.daily} daily challenges`;
  return "";
}
