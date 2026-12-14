import type { Intent, Provider } from "../intentBus";

/** Standard gamepad: left stick / d-pad steer, A boosts, Start pauses. Works with many adaptive controllers. */
export class GamepadProvider implements Provider {
  name = "gamepad";
  private cb: (i: Intent) => void = () => {};
  private raf = 0;
  private prevA = false;
  private prevStart = false;
  constructor(public player: 1 | 2 = 1) {}
  start() {
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const pads = navigator.getGamepads?.() ?? [];
      const gp = [...pads].find((p) => p && p.connected);
      if (!gp) return;
      const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : v);
      const b = (i: number) => !!gp.buttons[i]?.pressed;
      let x = dz(gp.axes[0] ?? 0), y = -dz(gp.axes[1] ?? 0);
      if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = 1; if (b(13)) y = -1;
      const a = b(0), st = b(9);
      const action = a && !this.prevA, pause = st && !this.prevStart;
      this.prevA = a; this.prevStart = st;
      if (x || y || action || pause || a) this.cb({ steer: [x, y], abs: false, action, pause, actionHeld: a, conf: 0.95, src: this.name, player: this.player });
    };
    loop();
  }
  stop() { cancelAnimationFrame(this.raf); }
  onIntent(cb: (i: Intent) => void) { this.cb = cb; }
}
