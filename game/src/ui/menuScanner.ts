/**
 * Moves the highlight through the buttons of a menu. It never moves by itself unless the player
 * turned on menu scanning, and any mouse, touch or key use pauses scanning and face navigation.
 */
export class MenuScanner {
  enabled = false;                 // menu scanning (auto-step)
  periodMs = 1200;
  /** Number of highlight moves since start — lets tests prove that an idle menu is still. */
  moves = 0;
  private idx = -1;
  private last = 0;
  private lastNudge = 0;
  private quietUntil = 0;
  constructor(private root: HTMLElement) {}

  items(): HTMLElement[] {
    const scope = this.root.querySelector<HTMLElement>(".screen.active .modal") ?? this.root.querySelector<HTMLElement>(".screen.active");
    const panel = this.root.querySelector<HTMLElement>("#engine.open");
    return [panel, panel ? null : scope].flatMap((s) => (s ? [...s.querySelectorAll<HTMLElement>("button:not([disabled]), summary, [data-scan]")] : []))
      .filter((e) => e.offsetParent !== null && !e.closest(".no-scan"));
  }

  reset() { this.idx = -1; this.last = performance.now(); this.clear(); }
  clear() { this.root.querySelectorAll(".scan-focus").forEach((e) => e.classList.remove("scan-focus")); }

  /** The player is using a mouse, touch or keyboard: leave the highlight alone for a while. */
  quiet(nowMs: number, ms = 10_000) { this.quietUntil = nowMs + ms; this.idx = -1; this.clear(); }
  isQuiet(nowMs: number) { return nowMs < this.quietUntil; }
  /** The player is in the middle of a blink or press: keep the highlight where it is. */
  wait(nowMs: number) { this.last = nowMs; }
  wake() { this.quietUntil = 0; this.last = performance.now(); }

  private focus(list: HTMLElement[]) {
    this.clear(); this.moves++;
    const el = list[this.idx];
    if (el) { el.classList.add("scan-focus"); el.focus({ preventScroll: false }); }
  }

  tick(nowMs: number) {
    if (!this.enabled || this.isQuiet(nowMs) || nowMs - this.last < this.periodMs) return;
    this.last = nowMs;
    const list = this.items(); if (!list.length) return;
    this.idx = (this.idx + 1) % list.length;
    this.focus(list);
  }

  nudge(dir: number, nowMs = performance.now(), gapMs = 0) {
    if (nowMs - this.lastNudge < gapMs) return;
    this.lastNudge = nowMs; this.last = nowMs;
    const list = this.items(); if (!list.length) return;
    const at = list.indexOf(document.activeElement as HTMLElement);
    if (at >= 0) this.idx = at;                                  // continue from what the player is on
    this.idx = this.idx < 0 ? (dir > 0 ? 0 : list.length - 1) : (this.idx + dir + list.length) % list.length;
    this.focus(list);
  }

  get current(): HTMLElement | undefined {
    const list = this.items(), a = document.activeElement as HTMLElement | null;
    return a && list.includes(a) ? a : list[this.idx];
  }
  activate() { const el = this.current; if (el) { el.click(); this.last = performance.now(); } }
}

/**
 * Head-driven menu steps: turn past the threshold, stay there for `holdMs`, then come back to the
 * middle before the next step. Smoothing and the dead zone keep tracking noise from moving anything.
 */
export class HeadStepper {
  private v = 0; private since = 0; private armed = false; private lastT = 0;
  constructor(public threshold = 0.65, public centre = 0.3, public holdMs = 300, public smoothMs = 80) {}
  reset() { this.v = 0; this.since = 0; this.armed = false; this.lastT = 0; }
  update(steer: number, nowMs: number): -1 | 0 | 1 {
    const dt = this.lastT ? Math.max(0, nowMs - this.lastT) : this.smoothMs * 3;
    this.lastT = nowMs;
    this.v += (steer - this.v) * (1 - Math.exp(-dt / this.smoothMs));
    const a = Math.abs(this.v);
    if (a < this.centre) { this.armed = true; this.since = 0; return 0; }
    if (!this.armed) return 0;
    if (a < this.threshold) { this.since = 0; return 0; }
    if (!this.since) { this.since = nowMs; return 0; }
    if (nowMs - this.since < this.holdMs) return 0;
    this.armed = false; this.since = 0;
    return this.v > 0 ? 1 : -1;
  }
}
