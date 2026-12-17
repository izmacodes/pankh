/**
 * PANKH API client. Anonymous players (id + token, no personal data), one per local profile.
 * Finished flights live in the on-device history and are sent whole; resending is always safe.
 */
import type { BoardEntry, FlightHistory, FlightRecord } from "../data/history";
import { activePlayer, keyFor, playerById } from "../data/profiles";

export interface Player { id: string; token: string; share_code: string; handle: string; }
export interface MetricRow { t_ms: number; rom_yaw?: number | null; rom_pitch?: number | null; reaction_ms?: number | null; blink_rate?: number | null; difficulty?: number | null; fatigue?: number | null; }

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "/api";
const PKEY = "pankh.player.v1";
type Err = Error & { status?: number };

export class ApiClient {
  online = false;
  /** Called when something was synced (the report refreshes itself). */
  onSync: () => void = () => {};
  private syncing?: Promise<void>;
  private renamed = new Set<string>();

  constructor(public history: FlightHistory) {
    addEventListener("online", () => this.sync());
    setInterval(() => { if (this.pending) this.sync(); }, 30000);
  }

  private load(id: string): Player | null { try { return JSON.parse(localStorage.getItem(keyFor(PKEY, id)) ?? "null"); } catch { return null; } }
  /** The active player's server identity (null until first online). */
  get player(): Player | null { return this.load(activePlayer().id); }

  private async req<T>(method: string, path: string, body?: unknown, who: Player | null = null): Promise<T> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (who) headers.Authorization = `Bearer ${who.token}`;
    const c = new AbortController(); const to = setTimeout(() => c.abort(), 8000);
    try {
      const r = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: c.signal });
      if (!r.ok) { const err = new Error(`${r.status}`) as Err; err.status = r.status; if (r.status < 500) this.online = true; throw err; }
      const out = r.status === 204 ? (undefined as T) : await r.json();
      this.online = true;
      return out;
    } catch (e) { if (!(e as Err).status || (e as Err).status! >= 500) this.online = false; throw e; } finally { clearTimeout(to); }
  }

  private async register(local: string): Promise<Player> {
    const handle = playerById(local)?.name ?? "Kite";
    const p = { ...(await this.req<Omit<Player, "handle">>("POST", "/players", { handle })), handle };
    localStorage.setItem(keyFor(PKEY, local), JSON.stringify(p));
    return p;
  }

  /** Makes sure the server knows this player; a server that was reset gets everything again. */
  async ensurePlayer(local = activePlayer().id): Promise<Player | null> {
    const have = this.load(local);
    try {
      if (!have) return await this.register(local);
      await this.req("GET", `/players/${have.id}/profile`, undefined, have);
      const name = playerById(local)?.name;
      if (name && name !== have.handle && !this.renamed.has(local + name)) {
        this.renamed.add(local + name);
        await this.req("PUT", `/players/${have.id}/handle`, { handle: name }, have).then(() => localStorage.setItem(keyFor(PKEY, local), JSON.stringify({ ...have, handle: name }))).catch(() => {});
      }
      return this.load(local);
    } catch (e) {
      const st = (e as Err).status;
      if (have && (st === 401 || st === 404)) {
        localStorage.removeItem(keyFor(PKEY, local));
        await this.history.forgetSync(local);
        try { return await this.register(local); } catch { return null; }
      }
      return have;
    }
  }

  async saveProfile(profile: { channel: string; calibration: unknown; a11y: unknown }) {
    const p = this.player; if (!p) return;
    try { await this.req("PUT", `/players/${p.id}/profile`, profile, p); } catch { /* saved locally; sent again with the next change */ }
  }
  async loadProfile(): Promise<{ channel: string; calibration: any; a11y: any } | null> {
    const p = this.player; if (!p) return null;
    try { return await this.req("GET", `/players/${p.id}/profile`, undefined, p); } catch { return null; }
  }

  /** Sends every flight the server does not have yet, for all players on this device. */
  sync(): Promise<void> {
    return (this.syncing ??= this.doSync().finally(() => { this.syncing = undefined; }));
  }
  private async doSync() {
    await this.history.ready;
    let sent = 0;
    for (const local of new Set(this.history.unsynced().map((f) => f.player))) {
      if (!(await this.ensurePlayer(local))) break;
      for (const f of this.history.unsynced(local)) {
        try { await this.send(f, this.load(local)!); await this.history.put({ ...f, synced: true }); sent++; }
        catch (e) {
          if ((e as Err).status === 422) { await this.history.put({ ...f, refused: true }); continue; }
          if (sent) this.onSync();
          return;                                                  // offline, busy or an older server: try again later
        }
      }
    }
    if (sent) this.onSync();
  }
  private send(f: FlightRecord, who: Player) {
    return this.req("POST", "/sessions/sync", {
      client_id: f.id, level: f.level, mode: f.mode, channel: f.channel, engine: f.engine, started_at: new Date(f.startedAt).toISOString(), duration_ms: Math.round(f.durationMs),
      score: f.score, stars: f.stars, completed: f.completed, avg_latency_ms: f.latencyMs, rest_prompts: f.restPrompts, accuracy: f.accuracy ?? null, metrics: f.metrics,
    }, who);
  }
  get pending() { return this.history.unsynced().length; }

  /** Top 10 + the player's own rank, or null when offline. */
  async board(level: number, channel: string, period: string): Promise<{ rows: BoardEntry[]; you: BoardEntry | null; total: number } | null> {
    const q = new URLSearchParams({ level: String(level), channel, period, tz: String(-new Date().getTimezoneOffset()) });
    try { return await this.req("GET", `/leaderboard/board?${q}`, undefined, this.player); }
    catch (e) {
      if ((e as Err).status !== 401) return null;
      try { return await this.req("GET", `/leaderboard/board?${q}`); } catch { return null; }
    }
  }
  /** Throws an Error with .status 404 (unknown code) or no status (offline). */
  async report(code: string): Promise<any> { return this.req("GET", `/reports/${encodeURIComponent(code)}`); }
}
