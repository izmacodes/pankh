/**
 * Turns a SignalSource (browser or Edge) + the player's ControlMapping into intents.
 * Also tracks face-lost (auto-pause after 1 s) and exposes the latest frame for visualisation.
 */
import type { ControlMapping } from "../../adapt/abilityDiscovery";
import { MappingRuntime, type MappedOutput } from "../../adapt/mapping";
import type { Intent, Provider } from "../intentBus";
import type { SignalSource, SourceFrame } from "./signalSource";

export class FaceChannel implements Provider {
  name = "face";
  private cb: (i: Intent) => void = () => {};
  runtime?: MappingRuntime;
  last?: SourceFrame;
  lastOut?: MappedOutput;
  lostSince: number | null = null;
  onLost: (lost: boolean) => void = () => {};
  onOutput: (o: MappedOutput, f: SourceFrame) => void = () => {};
  private lostNotified = false;

  constructor(public source: SignalSource, mapping: ControlMapping | null, public player: 1 | 2 = 1) {
    // The App forwards source frames to frame(); sources hold a single callback.
    if (mapping) this.runtime = new MappingRuntime(mapping);
  }

  setMapping(m: ControlMapping | null) { this.runtime = m ? new MappingRuntime(m) : undefined; }

  frame(f: SourceFrame) {
    this.last = f;
    const now = f.t;
    if (!f.face) {
      this.runtime?.lost();
      if (this.lostSince === null) this.lostSince = now;
      if (!this.lostNotified && now - this.lostSince > 1000) { this.lostNotified = true; this.onLost(true); }
      return;
    }
    if (this.lostNotified) this.onLost(false);
    this.lostSince = null; this.lostNotified = false;
    if (!this.runtime) return;
    const o = this.runtime.update(f.signals, now);
    this.lastOut = o;
    this.onOutput(o, f);
    this.cb({ steer: o.steer, abs: true, action: o.action, actionHeld: o.actionHeld, pause: o.pauseToggle, conf: 0.9, src: `face:${this.source.name}`, player: this.player });
  }

  start() {}
  stop() {}
  onIntent(cb: (i: Intent) => void) { this.cb = cb; }
}
