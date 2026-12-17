/**
 * Intent Bus — every input channel (keyboard, gamepad, switch, face, voice, Edge Engine)
 * publishes channel-agnostic intents; gameplay only ever reads intents.
 * - Freshest, most confident live steer wins (stale after 250 ms).
 * - Discrete actions/pauses are latched until read, so a 1-frame event from a 30 Hz
 *   provider is never lost by a 60 Hz game loop. Actions are OR-ed across providers.
 * - Kite & Charkhi co-op: player 1 owns steer-X, player 2 owns height (steer-Y) + boost.
 */
export interface Intent {
  steer: [number, number];
  /** true = absolute position (face), false = rate/velocity (keys, stick, voice). */
  abs: boolean;
  action: boolean;
  actionHeld?: boolean;
  pause?: boolean;
  lane?: number;          // scanning: choose lane index directly
  /** One discrete move: lanes left/right, rows down/up (voice). */
  step?: [number, number];
  conf: number;
  src: string;
  player?: 1 | 2;
}

export interface Provider {
  name: string;
  player: 1 | 2;
  start(): Promise<void> | void;
  stop(): void;
  onIntent(cb: (i: Intent) => void): void;
}

/** What one player's own input did this frame — drives the co-op panels. */
export interface PlayerActivity { steer: number; action: boolean; live: boolean; }
export interface ReadIntent extends Intent { sources: string[]; /** which input made the action */ actionSrc?: string; absY?: boolean; players?: [PlayerActivity, PlayerActivity]; }

const STALE_MS = 250;

export class IntentBus {
  private latest = new Map<string, Intent & { at: number }>();
  private pendingAction = new Map<number, string>();
  private pendingPause = false;
  private pendingLane = new Map<number, number>();
  private pendingStep = new Map<number, [number, number]>();
  providers: Provider[] = [];
  coop = false;

  add(p: Provider) {
    this.providers.push(p);
    p.onIntent((i) => this.publish({ ...i, player: i.player ?? p.player, src: i.src || p.name }));
  }

  remove(name: string) {
    const p = this.providers.find((x) => x.name === name);
    if (p) p.stop();
    this.providers = this.providers.filter((x) => x.name !== name);
    this.latest.delete(name);
  }

  has(name: string) { return this.providers.some((p) => p.name === name); }

  publish(i: Intent, now = performance.now()) {
    const player = i.player ?? 1;
    this.latest.set(i.src, { ...i, player, at: now });
    if (i.action) this.pendingAction.set(player, i.src);
    if (i.step) this.pendingStep.set(player, i.step);
    if (i.pause) this.pendingPause = true;
    if (i.lane !== undefined) this.pendingLane.set(player, i.lane);
  }

  private live(now: number, player?: 1 | 2) {
    return [...this.latest.values()].filter((i) => now - i.at < STALE_MS && (player === undefined || i.player === player));
  }

  private best(list: (Intent & { at: number })[]) {
    // Prefer intents that are actually steering, then confidence, then freshness.
    return list.reduce((a, b) => {
      const am = Math.abs(a.steer[0]) + Math.abs(a.steer[1]) > 0.02, bm = Math.abs(b.steer[0]) + Math.abs(b.steer[1]) > 0.02;
      if (am !== bm) return bm ? b : a;
      if (b.conf !== a.conf) return b.conf > a.conf ? b : a;
      return b.at > a.at ? b : a;
    });
  }

  /** Read and consume latched events. */
  read(now = performance.now()): ReadIntent {
    const none: ReadIntent = { steer: [0, 0], abs: false, action: false, conf: 0, src: "none", sources: [] };
    let out: ReadIntent;
    if (!this.coop) {
      const live = this.live(now);
      if (!live.length) out = none;
      else {
        const b = this.best(live);
        out = { ...b, sources: live.map((l) => l.src), actionHeld: live.some((l) => l.actionHeld) };
      }
      out.actionSrc = this.pendingAction.get(1) ?? this.pendingAction.get(2); out.action = out.actionSrc !== undefined;
      out.lane = this.pendingLane.get(1) ?? this.pendingLane.get(2);
      out.step = this.pendingStep.get(1) ?? this.pendingStep.get(2);
    } else {
      const p1 = this.live(now, 1), p2 = this.live(now, 2);
      const b1 = p1.length ? this.best(p1) : null, b2 = p2.length ? this.best(p2) : null;
      out = {
        steer: [b1?.steer[0] ?? 0, b2?.steer[1] ?? 0],
        abs: b1?.abs ?? false,
        action: this.pendingAction.has(2), actionSrc: this.pendingAction.get(2),
        actionHeld: p2.some((l) => l.actionHeld),
        lane: this.pendingLane.get(1),
        // The same role rule for spoken steps: P1 sideways only, P2 up/down only.
        step: this.pendingStep.size ? [this.pendingStep.get(1)?.[0] ?? 0, this.pendingStep.get(2)?.[1] ?? 0] : undefined,
        players: [
          { steer: this.pendingStep.get(1)?.[0] || b1?.steer[0] || 0, action: false, live: p1.length > 0 },
          { steer: this.pendingStep.get(2)?.[1] || b2?.steer[1] || 0, action: this.pendingAction.has(2), live: p2.length > 0 },
        ],
        conf: Math.min(b1?.conf ?? 0, b2?.conf ?? 0),
        src: `${b1?.src ?? "—"} + ${b2?.src ?? "—"}`,
        sources: [...p1, ...p2].map((l) => l.src),
      };
      out.absY = b2?.abs ?? false;
    }
    out.pause = this.pendingPause;
    this.pendingAction.clear(); this.pendingLane.clear(); this.pendingStep.clear(); this.pendingPause = false;
    return out;
  }

  stopAll() { this.providers.forEach((p) => p.stop()); this.providers = []; this.latest.clear(); }
}
