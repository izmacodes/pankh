/**
 * Spoken flight commands → intents. The recogniser itself lives in speechListener.ts.
 * Each direction word moves exactly one lane or row.
 */
import { matchCommand, type VoiceCmd } from "../voiceCommands";
import { CommandGate } from "../commandMatcher";
import type { Intent, Provider } from "../intentBus";

export const STEPS: Partial<Record<VoiceCmd, [number, number]>> = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] };

export class VoiceProvider implements Provider {
  name = "voice";
  private cb: (i: Intent) => void = () => {};
  private gate = new CommandGate(400);
  lastHeard = "";
  constructor(public player: 1 | 2 = 1) {}

  /** Returns the command that was acted on, or null. */
  hear(text: string, now = performance.now()): VoiceCmd | null {
    this.lastHeard = text;
    const cmd = matchCommand(text)?.cmd;
    if (!cmd || cmd === "go" || !this.gate.accept(cmd, now)) return null;     // already flying: "go" / "resume" change nothing
    this.cb({ steer: [0, 0], abs: false, action: cmd === "boost", pause: cmd === "pause", step: STEPS[cmd], conf: 0.8, src: this.name, player: this.player });
    return cmd;
  }
  start() {}
  stop() {}
  onIntent(cb: (i: Intent) => void) { this.cb = cb; }
}
