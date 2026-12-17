import type { Intent, Provider } from "../intentBus";

/** Keys that keep their own job unless the player teaches one of them as the switch. */
const RESERVED = /^(Tab|Escape|Arrow.*|Key[WASDPEV]|Shift.*|Control.*|Alt.*|Meta.*|CapsLock|F\d+|Page.*|Home|End|ContextMenu)$/;

export type SwitchBinding = string;   // "" = any input · "key:KeyJ" · "mouse:0" · "pad:3"
export function describeSwitch(b: SwitchBinding): string {
  if (!b) return "Any key, mouse button, touch or gamepad button";
  const [kind, v] = b.split(":");
  if (kind === "mouse") return ["Left", "Middle", "Right"][Number(v)] ? `${["Left", "Middle", "Right"][Number(v)]} mouse button / touch` : `Mouse button ${Number(v) + 1}`;
  if (kind === "pad") return `Gamepad button ${Number(v) + 1}`;
  return `Key: ${v.replace(/^(Key|Digit)/, "")}`;
}

/** Does this key press count as the switch? */
export function isSwitchKey(b: SwitchBinding, code: string) { return b ? b === `key:${code}` : !RESERVED.test(code); }

/**
 * One switch: any single key, mouse button, touch or gamepad button.
 * Short press = select; hold ≥ 1.5 s = pause. Lane scanning itself is driven by the game.
 * As the charkhi holder (co-op) the one switch does both jobs: hold = climb, let go = glide down, quick tap = boost.
 */
export class SwitchProvider implements Provider {
  name = "switch";
  private cb: (i: Intent) => void = () => {};
  private downAt: number | null = null;
  private holdTimer = 0; private raf = 0; private padWas = new Set<number>(); private climbT = 0;
  constructor(public player: 1 | 2 = 1, public binding: SwitchBinding = "", private climb = false, public pauseMs = 1500) {}

  private send(i: Partial<Intent>) { this.cb({ steer: [0, 0], abs: false, action: false, conf: 1, src: this.name, player: this.player, ...i }); }
  private press() {
    if (this.downAt !== null) return;
    this.downAt = performance.now();
    if (this.climb) return;
    this.send({ action: true, actionHeld: true });
    this.holdTimer = window.setTimeout(() => this.send({ pause: true }), this.pauseMs);
  }
  private release() {
    if (this.downAt === null) return;
    if (this.climb && performance.now() - this.downAt < 250) this.send({ action: true });
    this.downAt = null; clearTimeout(this.holdTimer);
  }

  private keyDown = (e: KeyboardEvent) => {
    if (!isSwitchKey(this.binding, e.code)) return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "SELECT") return;
    if ((tag === "BUTTON" || tag === "A" || tag === "SUMMARY") && (e.code === "Space" || e.code === "Enter")) return; // native activation
    e.preventDefault();
    if (!e.repeat) this.press();
  };
  private keyUp = (e: KeyboardEvent) => { if (isSwitchKey(this.binding, e.code)) this.release(); };
  private ptrDown = (e: PointerEvent) => {
    if (this.binding && this.binding !== `mouse:${e.button}`) return;
    if ((e.target as HTMLElement)?.closest?.("button,input,select,a,.panel")) return;      // aimed at something
    this.press();
  };
  private ptrUp = () => this.release();
  /** The menu scanner hands over presses made while the pointer rests on a button. */
  pressFromMenu() { this.press(); }

  private poll = () => {
    this.raf = requestAnimationFrame(this.poll);
    const now = new Set<number>();
    for (const p of navigator.getGamepads?.() ?? []) p?.buttons.forEach((b, i) => { if (b.pressed && (!this.binding || this.binding === `pad:${i}`)) now.add(i); });
    if (now.size && !this.padWas.size) this.press();
    if (!now.size && this.padWas.size) this.release();
    this.padWas = now;
  };

  start() {
    addEventListener("keydown", this.keyDown); addEventListener("keyup", this.keyUp);
    addEventListener("pointerdown", this.ptrDown); addEventListener("pointerup", this.ptrUp);
    this.poll();
    if (this.climb) this.climbT = window.setInterval(() => {
      const held = this.downAt !== null && performance.now() - this.downAt >= 250;
      this.send({ steer: [0, held ? 1 : -0.45], actionHeld: held });
    }, 33);
  }
  stop() {
    removeEventListener("keydown", this.keyDown); removeEventListener("keyup", this.keyUp);
    removeEventListener("pointerdown", this.ptrDown); removeEventListener("pointerup", this.ptrUp);
    clearTimeout(this.holdTimer); clearInterval(this.climbT); cancelAnimationFrame(this.raf); this.downAt = null;
  }
  onIntent(cb: (i: Intent) => void) { this.cb = cb; }
}
