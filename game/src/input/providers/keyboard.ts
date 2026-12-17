import type { Intent, Provider } from "../intentBus";

/** Arrow keys / WASD steer (rate control), Space boosts, P or Esc pauses. */
export class KeyboardProvider implements Provider {
  name = "keyboard";
  private keys = new Set<string>();
  private cb: (i: Intent) => void = () => {};
  private timer = 0;
  private onDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    // Space/Enter on a focused button is a native click — don't also emit an action.
    if ((tag === "BUTTON" || tag === "A" || tag === "SUMMARY") && (e.code === "Space" || e.code === "Enter")) return;
    if (this.only && !this.only.includes(e.code)) return;
    this.keys.add(e.code);
    if (e.code === "Space" && !e.repeat) { this.emit(true, false); e.preventDefault(); }
    if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) this.emit(false, true);
    if (!e.repeat && e.code !== "Space") this.emit();
    if (e.code.startsWith("Arrow")) e.preventDefault();
  };
  // Letting go stops at once (the bus would otherwise keep the last value for a moment).
  private onUp = (e: KeyboardEvent) => { if (this.keys.delete(e.code)) this.emit(); };

  /** In co-op the charkhi holder (P2) may use only some keys. */
  constructor(public player: 1 | 2 = 1, private only?: string[], name?: string) { if (name) this.name = name; }

  private steer(): [number, number] {
    const k = this.keys;
    const x = (k.has("ArrowRight") || k.has("KeyD") ? 1 : 0) - (k.has("ArrowLeft") || k.has("KeyA") ? 1 : 0);
    const y = (k.has("ArrowUp") || k.has("KeyW") ? 1 : 0) - (k.has("ArrowDown") || k.has("KeyS") ? 1 : 0);
    return [x, y];
  }
  private emit(action = false, pause = false) {
    this.cb({ steer: this.steer(), abs: false, action, pause, actionHeld: this.keys.has("Space"), conf: 1, src: this.name, player: this.player });
  }
  start() {
    addEventListener("keydown", this.onDown);
    addEventListener("keyup", this.onUp);
    this.timer = window.setInterval(() => { if (this.keys.size) this.emit(); }, 33);
  }
  stop() { removeEventListener("keydown", this.onDown); removeEventListener("keyup", this.onUp); clearInterval(this.timer); this.keys.clear(); }
  onIntent(cb: (i: Intent) => void) { this.cb = cb; }
}
