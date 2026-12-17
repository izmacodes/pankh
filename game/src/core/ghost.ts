/**
 * Ghost birds: a recorded flight that flies along with the player. It is the player's own best run, or
 * the real flights of the others in a Challenge. Nothing is simulated: the path is what they flew.
 */
export interface Ghost { name: string; color: number; step: number; /** x, y, z in tenths, one triple per step */ pts: number[]; score: number; }
export const GHOST_STEP = 200;
export const GHOST_COLORS = [0x5ce1e6, 0xff8fab, 0xffd166, 0x9fe5b9];

export class GhostRecorder {
  private pts: number[] = []; private next = 0;
  push(tMs: number, b: { x: number; y: number; z: number }) {
    while (tMs >= this.next && this.pts.length < 9000) { this.pts.push(Math.round(b.x * 10), Math.round(b.y * 10), Math.round(b.z * 10)); this.next += GHOST_STEP; }
  }
  done(name: string, score: number, color = GHOST_COLORS[0]): Ghost { return { name, score, color, step: GHOST_STEP, pts: this.pts }; }
}

/** Where that bird was after `tMs` of its own flight. `over` = its flight had ended by then. */
export function ghostAt(g: Ghost, tMs: number): { x: number; y: number; z: number; over: boolean } {
  const n = g.pts.length / 3, f = Math.max(0, Math.min(n - 1, tMs / g.step)), i = Math.floor(f), j = Math.min(n - 1, i + 1), k = f - i;
  const at = (o: number) => ((g.pts[i * 3 + o] ?? 0) * (1 - k) + (g.pts[j * 3 + o] ?? 0) * k) / 10;
  return { x: at(0), y: at(1), z: at(2), over: tMs / g.step > n - 1 };
}
/** Place in the race right now, 1 = in front. `zs` are the others; further along = smaller z. */
export const placeNow = (myZ: number, zs: number[]) => 1 + zs.filter((z) => z < myZ - 0.5).length;
export const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
