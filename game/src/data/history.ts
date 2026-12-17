/**
 * Every flight is saved on this device the moment it ends (IndexedDB), then synced.
 * A copy stays in memory so the report opens instantly; `synced` marks what the server has.
 */
import type { MetricRow } from "../api/client";

export interface FlightRecord {
  id: string;                 // made here; the server uses it to ignore repeats
  player: string;             // local profile id
  name: string;
  startedAt: number;
  level: number; mode: string; channel: string; engine: string;
  durationMs: number;
  score: number; stars: number; completed: boolean;
  diyas: number; freed: number; hits: number;
  latencyMs: number;
  romYaw: number | null; romPitch: number | null; reactionMs: number | null;
  difficulty: number | null;
  restPrompts: number;
  /** Share of lamps, rings and cages collected (missing in flights from older versions). */
  accuracy?: number | null;
  /** Flights of one Challenge share this, and say which controls were used. */
  matchId?: string; controls?: string;
  metrics: MetricRow[];
  synced: boolean;
  /** Server said this result is not valid; kept locally, not retried. */
  refused?: boolean;
}

const DB = "pankh", STORE = "flights";
const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error("blocked"));
});

export class FlightHistory {
  private all = new Map<string, FlightRecord>();
  private db?: IDBDatabase;
  ready: Promise<void>;
  constructor() {
    this.ready = (async () => {
      this.db = await open();
      const rows = await new Promise<FlightRecord[]>((ok, no) => { const r = this.db!.transaction(STORE).objectStore(STORE).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
      rows.forEach((f) => { if (!this.all.has(f.id)) this.all.set(f.id, f); });
      navigator.storage?.persist?.().catch(() => {});
    })().catch((e) => console.warn("[history] this browser blocks local storage; flights last until the page closes:", e));
  }
  async put(f: FlightRecord) {
    this.all.set(f.id, f);
    await this.ready;
    if (!this.db) return;
    await new Promise<void>((ok, no) => { const t = this.db!.transaction(STORE, "readwrite"); t.objectStore(STORE).put(f); t.oncomplete = () => ok(); t.onerror = () => no(t.error); });
  }
  /** Newest first. */
  list(player?: string) { return [...this.all.values()].filter((f) => !player || f.player === player).sort((a, b) => b.startedAt - a.startedAt); }
  unsynced(player?: string) { return this.list(player).filter((f) => !f.synced && !f.refused).reverse(); }
  /** The server forgot this player (for example a free host restarted): send everything again. */
  async forgetSync(player: string) { for (const f of this.list(player)) if (f.synced) await this.put({ ...f, synced: false }); }
}

const avg = (a: (number | null | undefined)[]) => { const v = a.filter((x): x is number => typeof x === "number"); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
export const summarise = (m: MetricRow[]) => ({ romYaw: avg(m.map((r) => r.rom_yaw)), romPitch: avg(m.map((r) => r.rom_pitch)), reactionMs: avg(m.map((r) => r.reaction_ms)), difficulty: m.at(-1)?.difficulty ?? null });

/** At most `max` evenly spaced rows, so a long flight still syncs in one request. */
export function thin(rows: MetricRow[], max = 300): MetricRow[] {
  if (rows.length <= max) return rows;
  return Array.from({ length: max }, (_, i) => rows[Math.floor((i * rows.length) / max)]);
}

export interface ReportRow {
  key: string; startedAt: number; level: number; mode: string; channel: string; score: number; stars: number; completed: boolean;
  durationMs: number | null; romYaw: number | null; romPitch: number | null; reactionMs: number | null; accuracy: number | null; restPrompts: number; synced: boolean;
}
/** Local flights + server flights without duplicates (matched by the id made on the device). Newest first. */
export function mergeReport(local: FlightRecord[], server: any[]): ReportRow[] {
  const out = new Map<string, ReportRow>();
  for (const s of server) {
    const key = s.client_id ?? s.id;
    out.set(key, { key, startedAt: Date.parse(/Z|[+-]\d\d:?\d\d$/.test(s.started_at) ? s.started_at : s.started_at + "Z"), level: s.level, mode: s.mode, channel: s.channel, score: s.score ?? 0, stars: s.stars ?? 0, completed: !!s.completed,
      durationMs: s.duration_ms ?? null, romYaw: s.rom_yaw ?? null, romPitch: s.rom_pitch ?? null, reactionMs: s.reaction_ms ?? null, accuracy: s.accuracy ?? null, restPrompts: s.rest_prompts ?? 0, synced: true });
  }
  for (const f of local) out.set(f.id, { key: f.id, startedAt: f.startedAt, level: f.level, mode: f.mode, channel: f.channel, score: f.score, stars: f.stars, completed: f.completed,
    durationMs: f.durationMs, romYaw: f.romYaw, romPitch: f.romPitch, reactionMs: f.reactionMs, accuracy: f.accuracy ?? null, restPrompts: f.restPrompts, synced: f.synced || out.has(f.id) });
  return [...out.values()].sort((a, b) => b.startedAt - a.startedAt);
}

export interface BoardEntry { rank: number; handle: string; score: number; stars: number; me: boolean; pending?: boolean; }
/** Best finished flights on this device for one sky + channel. Free Flight is never ranked. */
export function deviceBoard(all: FlightRecord[], level: number, channel: string, since: number, me: string, onlyPending = false): BoardEntry[] {
  const best = new Map<string, FlightRecord>();
  for (const f of all) {
    if (f.level !== level || f.channel !== channel || !f.completed || f.mode === "free" || f.refused || f.startedAt + f.durationMs < since || (onlyPending && f.synced)) continue;
    const b = best.get(f.player);
    if (!b || f.score > b.score) best.set(f.player, f);
  }
  return rankRows([...best.values()].map((f) => ({ rank: 0, handle: f.name, score: f.score, stars: f.stars, me: f.player === me, pending: !f.synced })));
}
export function rankRows(rows: BoardEntry[]): BoardEntry[] {
  const s = [...rows].sort((a, b) => b.score - a.score || a.handle.localeCompare(b.handle));
  s.forEach((r, i) => { r.rank = i && s[i - 1].score === r.score ? s[i - 1].rank : i + 1; });
  return s;
}
/** Start of "today" / the last 7 days / everything, in the player's own time zone. */
export function periodStart(p: "today" | "week" | "all", now = new Date()): number {
  if (p === "all") return 0;
  const d = new Date(now); d.setHours(0, 0, 0, 0);
  if (p === "week") d.setDate(d.getDate() - 6);
  return d.getTime();
}
