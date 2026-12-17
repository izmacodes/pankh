/** The daily challenge: one sky per calendar day, the same track for everyone, worked out without a server. */
import { LEVELS, type LevelDef } from "../core/levels";
import { Rng } from "../core/rng";
import type { Progress } from "../ui/progress";

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function dailyFor(d = new Date()): { key: string; idx: number; level: LevelDef } {
  const key = dayKey(d), seed = [...key].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0, 0x811c9dc5), r = new Rng(seed);
  const idx = r.int(0, LEVELS.length - 1), L = LEVELS[idx];
  return { key, idx, level: { ...L, seed: seed % 1_000_000, tutorial: [], goal: { ...L.goal, diyas: L.goal.diyas + r.int(0, 5) } } };
}

/** Marks today's challenge as finished. Returns false when it already was. */
export function recordDaily(p: Progress, d = new Date()): boolean {
  const key = dayKey(d); if (p.daily?.last === key) return false;
  const y = new Date(d); y.setDate(y.getDate() - 1);
  p.daily = { last: key, streak: p.daily?.last === dayKey(y) ? p.daily.streak + 1 : 1, total: (p.daily?.total ?? 0) + 1 };
  return true;
}
export const dailyDone = (p: Progress, d = new Date()) => p.daily?.last === dayKey(d);
