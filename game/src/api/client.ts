/**
 * PANKH API client. Anonymous player (UUID + token, no PII). If the API is down or the device
 * is offline, writes are queued in localStorage and synced later — the game never blocks.
 */
export interface Player { id: string; token: string; share_code: string; handle: string; }
export interface SessionStart { level: number; mode: string; channel: string; engine: string; }
export interface SessionEnd { score: number; stars: number; completed: boolean; avg_latency_ms: number; }
export interface MetricRow { t_ms: number; rom_yaw?: number | null; rom_pitch?: number | null; reaction_ms?: number | null; blink_rate?: number | null; difficulty?: number | null; fatigue?: number | null; }
export interface LeaderRow { handle: string; score: number; stars: number; channel?: string; }

type Queued = { method: string; path: string; body?: unknown; localSession?: string };

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "/api";
const PKEY = "pankh.player.v1", QKEY = "pankh.queue.v1", MAPKEY = "pankh.sessionmap.v1";

export class ApiClient {
  player: Player | null = null;
  online = false;
  private queue: Queued[] = [];
  private sessionMap: Record<string, string> = {};   // local session id → server id

  constructor() {
    try { this.player = JSON.parse(localStorage.getItem(PKEY) ?? "null"); } catch { /* */ }
    try { this.queue = JSON.parse(localStorage.getItem(QKEY) ?? "[]"); } catch { /* */ }
    try { this.sessionMap = JSON.parse(localStorage.getItem(MAPKEY) ?? "{}"); } catch { /* */ }
    addEventListener("online", () => this.flush());
    setInterval(() => this.flush(), 30000);
  }

  private persist() {
    localStorage.setItem(QKEY, JSON.stringify(this.queue.slice(-500)));
    localStorage.setItem(MAPKEY, JSON.stringify(this.sessionMap));
  }

  private async req<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (auth && this.player) headers.Authorization = `Bearer ${this.player.token}`;
    const c = new AbortController(); const to = setTimeout(() => c.abort(), 8000);
    try {
      const r = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: c.signal });
      if (!r.ok) { const err = new Error(`${r.status}`) as Error & { status: number }; err.status = r.status; throw err; }
      this.online = true;
      return r.status === 204 ? (undefined as T) : await r.json();
    } finally { clearTimeout(to); }
  }

  async health(): Promise<boolean> {
    try { await this.req("GET", "/health", undefined, false); return true; } catch { this.online = false; return false; }
  }

  async ensurePlayer(handle: string): Promise<Player | null> {
    if (this.player) {
      // The server may have been reset (e.g. a free host restarting): if it no longer knows this
      // player, register again instead of silently failing every save.
      try { await this.req("GET", `/players/${this.player.id}/profile`); return this.player; }
      catch (e) {
        const st = (e as { status?: number }).status;
        if (st !== 401 && st !== 404) return this.player;      // offline: keep it, sync later
        handle = this.player.handle || handle;
        this.player = null; this.queue = []; this.sessionMap = {};
        localStorage.removeItem(PKEY); this.persist();
      }
    }
    try {
      const p = await this.req<Omit<Player, "handle">>("POST", "/players", { handle }, false);
      this.player = { ...p, handle };
      localStorage.setItem(PKEY, JSON.stringify(this.player));
      return this.player;
    } catch { return null; }
  }

  async saveProfile(profile: { channel: string; calibration: unknown; a11y: unknown }) {
    if (!this.player) return;
    await this.send({ method: "PUT", path: `/players/${this.player.id}/profile`, body: profile });
  }
  async loadProfile(): Promise<{ channel: string; calibration: any; a11y: any } | null> {
    if (!this.player) return null;
    try { return await this.req("GET", `/players/${this.player.id}/profile`); } catch { return null; }
  }

  /** Returns a local session id immediately; the server id is resolved when online. */
  startSession(s: SessionStart): string {
    const local = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.queue.push({ method: "POST", path: "/sessions", body: s, localSession: local });
    this.persist(); this.flush();
    return local;
  }
  metrics(local: string, rows: MetricRow[]) {
    if (!rows.length) return;
    for (let i = 0; i < rows.length; i += 200) this.queue.push({ method: "POST", path: `/sessions/{${local}}/metrics`, body: rows.slice(i, i + 200) });
    this.persist(); this.flush();
  }
  endSession(local: string, e: SessionEnd) {
    this.queue.push({ method: "PATCH", path: `/sessions/{${local}}`, body: e });
    this.persist(); this.flush();
  }

  private async send(q: Queued) { this.queue.push(q); this.persist(); await this.flush(); }

  private flushing = false;
  async flush() {
    if (this.flushing || !this.player || !navigator.onLine) return;
    this.flushing = true;
    try {
      while (this.queue.length) {
        const q = this.queue[0];
        let path = q.path;
        const m = path.match(/\{(local-[^}]+)\}/);
        if (m) {
          const sid = this.sessionMap[m[1]];
          if (!sid) { this.queue.shift(); continue; } // session never created → drop dependent write
          path = path.replace(m[0], sid);
        }
        try {
          const res = await this.req<{ id?: string }>(q.method, path, q.body);
          if (q.localSession && res?.id) this.sessionMap[q.localSession] = res.id;
          this.queue.shift();
        } catch (e) {
          const st = (e as { status?: number }).status;
          if (st && st >= 400 && st < 500 && st !== 429) { this.queue.shift(); continue; } // bad request: drop
          break; // offline / server down: retry later
        }
      }
    } finally { this.flushing = false; this.persist(); }
  }

  get pending() { return this.queue.length; }

  async leaderboard(level: number, channel?: string): Promise<LeaderRow[]> {
    const q = new URLSearchParams({ level: String(level) }); if (channel) q.set("channel", channel);
    try { return await this.req("GET", `/leaderboard?${q}`, undefined, false); } catch { return []; }
  }
  /** Throws an Error with .status 404 (unknown code) or no status (offline). */
  async report(code: string): Promise<any> { return this.req("GET", `/reports/${encodeURIComponent(code)}`, undefined, false); }
}
