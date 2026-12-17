/**
 * A Challenge for 1 to 4 people on this device. Everyone flies the same sky with fixed difficulty and
 * their own controls. The flights themselves live in the flight history (so they reach the report, the
 * leaderboards and the server like any other flight) and share `matchId`.
 */
import type { FlightRecord } from "./history";
import type { Ghost } from "../core/ghost";

export const MAX_PLAYERS = 4;
export interface Match { id: string; level: number; players: string[]; turn: number; host: string; /** flights already flown, to fly along as ghosts */ ghosts: Ghost[]; }
export const newMatch = (players: string[], level: number, host: string): Match => ({ id: `m-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, level, players: players.slice(0, MAX_PLAYERS), turn: 0, host, ghosts: [] });

export interface Standing extends FlightRecord { rank: number; best: { score: boolean; time: boolean; accuracy: boolean; reaction: boolean }; }
/** Ranked by score. `best` marks the winner of each column; time counts only for flights that reached the gate. */
export function standings(flights: FlightRecord[]): Standing[] {
  const s = [...flights].sort((a, b) => b.score - a.score || b.stars - a.stars);
  const top = (f: (x: FlightRecord) => number | null | undefined, low = false) => { const v = s.map(f).filter((x): x is number => typeof x === "number"); return v.length ? (low ? Math.min(...v) : Math.max(...v)) : NaN; };
  const score = top((x) => x.score), time = top((x) => (x.completed ? x.durationMs : null), true), acc = top((x) => x.accuracy), re = top((x) => x.reactionMs, true);
  let rank = 0;
  return s.map((x, i) => { if (!i || s[i - 1].score !== x.score) rank = i + 1; return { ...x, rank, best: { score: x.score === score, time: x.completed && x.durationMs === time, accuracy: x.accuracy === acc, reaction: x.reactionMs === re } }; });
}
