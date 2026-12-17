import { describe, expect, it } from "vitest";
import { MAX_PLAYERS, newMatch, standings } from "../src/data/match";
import type { FlightRecord } from "../src/data/history";

const f = (name: string, o: Partial<FlightRecord>) => ({ id: name, player: name, name, score: 100, stars: 1, completed: true, durationMs: 60_000, accuracy: 0.5, reactionMs: 400, ...o }) as FlightRecord;

describe("Challenge comparison", () => {
  it("ranks by score and marks the best of each column", () => {
    const r = standings([f("a", { score: 200, reactionMs: 500 }), f("b", { score: 300, durationMs: 70_000, accuracy: 0.9 }), f("c", { score: 100, completed: false, durationMs: 5_000, reactionMs: null })]);
    expect(r.map((x) => [x.name, x.rank])).toEqual([["b", 1], ["a", 2], ["c", 3]]);
    expect(r[0].best).toMatchObject({ score: true, accuracy: true, time: false });
    expect(r[1].best.time).toBe(true);                            // an unfinished flight never has the best time
    expect(r[2].best).toMatchObject({ time: false, reaction: false });
  });
  it("equal scores share a place", () => { expect(standings([f("a", {}), f("b", {})]).map((x) => x.rank)).toEqual([1, 1]); });
  it("holds at most four players", () => { expect(newMatch(["1", "2", "3", "4", "5"], 0, "1").players).toHaveLength(MAX_PLAYERS); });
});
