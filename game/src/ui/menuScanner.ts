/**
 * Makes every menu usable with ONE input: focus steps through buttons every P ms and any
 * action (switch press, blink, mouth, voice "go") activates the focused element.
 * Face users in full-3D mode can also move focus by steering left/right.
 */
export class MenuScanner {
  enabled = false;
  periodMs = 1200;
  private idx = -1;
  private last = 0;
  private lastNudge = 0;
  constructor(private root: HTMLElement) {}

  private items(): HTMLElement[] {
    const modal = this.root.querySelector<HTMLElement>(".screen.active .modal, .screen.active");
    const scope = modal ?? this.root;
    return [...scope.querySelectorAll<HTMLElement>("button:not([disabled]), [data-scan]")].filter((e) => e.offsetParent !== null && !e.closest(".no-scan"));
  }

  reset() { this.idx = -1; this.last = performance.now(); this.root.querySelectorAll(".scan-focus").forEach((e) => e.classList.remove("scan-focus")); }

  private focus(list: HTMLElement[]) {
    this.root.querySelectorAll(".scan-focus").forEach((e) => e.classList.remove("scan-focus"));
    const el = list[this.idx];
    if (el) { el.classList.add("scan-focus"); el.focus({ preventScroll: false }); }
  }

  tick(nowMs: number) {
    if (!this.enabled) return;
    if (nowMs - this.last < this.periodMs) return;
    this.last = nowMs;
    const list = this.items(); if (!list.length) return;
    this.idx = (this.idx + 1) % list.length;
    this.focus(list);
  }

  nudge(dir: number, nowMs: number) {
    if (nowMs - this.lastNudge < 450) return;
    this.lastNudge = nowMs; this.last = nowMs;
    const list = this.items(); if (!list.length) return;
    this.idx = (this.idx + dir + list.length) % list.length;
    this.focus(list);
  }

  activate() {
    const list = this.items();
    const el = (document.activeElement && list.includes(document.activeElement as HTMLElement)) ? document.activeElement as HTMLElement : list[this.idx];
    if (el) { el.click(); this.reset(); }
  }
}
