/**
 * Switch / one-signal scanning (standard AAC technique) with adaptive timing:
 * lanes highlight in turn every P ms; a press selects the highlighted lane.
 * If presses repeatedly land in the first 20% of a highlight (i.e. "late" for the previous one),
 * P grows 10%; consistently early & confident presses shrink it slowly.
 */
export class ScanController {
  index = 0;
  private lastStep = 0;
  private lateCount = 0;
  private quickCount = 0;
  constructor(public items = 3, public periodMs = 1200, public minMs = 600, public maxMs = 3000, public adaptive = true) {}

  tick(nowMs: number): boolean {
    if (this.lastStep === 0) this.lastStep = nowMs;
    if (nowMs - this.lastStep >= this.periodMs) {
      this.lastStep = nowMs;
      this.index = (this.index + 1) % this.items;
      return true;
    }
    return false;
  }

  /** While an action is being held, the lit lane waits: what the player started to choose is what they get. */
  wait(dtMs: number) { if (this.lastStep) this.lastStep += dtMs; }

  /** Returns the selected index. */
  press(nowMs: number): number {
    const frac = (nowMs - this.lastStep) / this.periodMs;
    let selected = this.index;
    if (frac < 0.2) {
      // Probably meant the previous item.
      selected = (this.index - 1 + this.items) % this.items;
      if (this.adaptive && ++this.lateCount >= 2) { this.periodMs = Math.min(this.maxMs, this.periodMs * 1.1); this.lateCount = 0; }
    } else if (frac < 0.6) {
      if (this.adaptive && ++this.quickCount >= 6) { this.periodMs = Math.max(this.minMs, this.periodMs * 0.95); this.quickCount = 0; }
    }
    return selected;
  }

  get phase() { return 0; }
  progress(nowMs: number) { return Math.min(1, (nowMs - this.lastStep) / this.periodMs); }
}
