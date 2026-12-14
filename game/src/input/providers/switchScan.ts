import type { Intent, Provider } from "../intentBus";

/**
 * Single switch: any one key (default Space/Enter), mouse button or touch.
 * Short press = select/boost; hold ≥ 1.5 s = pause. Lane scanning itself is driven by the game.
 */
export class SwitchProvider implements Provider {
  name = "switch";
  private cb: (i: Intent) => void = () => {};
  private downAt: number | null = null;
  private holdTimer = 0;
  constructor(public player: 1 | 2 = 1, public codes = ["Space", "Enter", "NumpadEnter"], public pauseMs = 1500) {}

  private down = (e: Event) => {
    if (e instanceof KeyboardEvent) {
      if (!this.codes.includes(e.code) || e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "BUTTON" || tag === "A" || tag === "INPUT" || tag === "SELECT" || tag === "SUMMARY") return; // native activation
      e.preventDefault();
    }
    if (e instanceof PointerEvent && (e.target as HTMLElement)?.closest("button,input,select,a,.panel")) return;
    if (this.downAt !== null) return;
    this.downAt = performance.now();
    this.cb({ steer: [0, 0], abs: false, action: true, actionHeld: true, conf: 1, src: this.name, player: this.player });
    this.holdTimer = window.setTimeout(() => {
      this.cb({ steer: [0, 0], abs: false, action: false, pause: true, conf: 1, src: this.name, player: this.player });
    }, this.pauseMs);
  };
  private up = (e: Event) => {
    if (e instanceof KeyboardEvent && !this.codes.includes(e.code)) return;
    this.downAt = null;
    clearTimeout(this.holdTimer);
  };
  start() {
    addEventListener("keydown", this.down); addEventListener("keyup", this.up);
    addEventListener("pointerdown", this.down); addEventListener("pointerup", this.up);
  }
  stop() {
    removeEventListener("keydown", this.down); removeEventListener("keyup", this.up);
    removeEventListener("pointerdown", this.down); removeEventListener("pointerup", this.up);
    clearTimeout(this.holdTimer);
  }
  onIntent(cb: (i: Intent) => void) { this.cb = cb; }
}
