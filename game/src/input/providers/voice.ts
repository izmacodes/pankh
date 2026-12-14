/**
 * Voice commands. Primary path: Whisper on the Edge Engine (OpenVINO GenAI, fully offline).
 * Optional browser path (Web Speech API) is OFF by default and clearly labelled, because some
 * browsers send audio to an online service — that would break PANKH's privacy promise.
 */
import { matchCommand, type VoiceCmd } from "../voiceCommands";
import type { Intent, Provider } from "../intentBus";

export class VoiceProvider implements Provider {
  name = "voice";
  private cb: (i: Intent) => void = () => {};
  private rec: any = null;
  private holdTimer = 0;
  lastHeard = "";
  onHeard: (text: string, cmd: VoiceCmd | null) => void = () => {};
  constructor(public player: 1 | 2 = 1, public useBrowser = false, public lang = "en-IN") {}

  static browserSupported() { return !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition); }

  /** Called with Edge Engine voice events or browser transcripts. */
  hear(text: string, preMatched?: string) {
    this.lastHeard = text;
    const m = preMatched ? { cmd: preMatched as VoiceCmd, conf: 1 } : matchCommand(text);
    this.onHeard(text, m?.cmd ?? null);
    if (!m) return;
    const steer: Record<string, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] };
    const s = steer[m.cmd];
    if (s) {
      // Voice = short nudges: steer for 450 ms.
      clearInterval(this.holdTimer);
      const until = performance.now() + 450;
      const emit = () => this.cb({ steer: s, abs: false, action: false, conf: 0.8, src: this.name, player: this.player });
      emit();
      this.holdTimer = window.setInterval(() => (performance.now() < until ? emit() : clearInterval(this.holdTimer)), 50);
    } else if (m.cmd === "boost") this.cb({ steer: [0, 0], abs: false, action: true, conf: 0.8, src: this.name, player: this.player });
    else if (m.cmd === "pause" || m.cmd === "go") this.cb({ steer: [0, 0], abs: false, action: false, pause: true, conf: 0.8, src: this.name, player: this.player });
  }

  start() {
    if (!this.useBrowser || !VoiceProvider.browserSupported()) return;
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    this.rec = new SR();
    this.rec.continuous = true; this.rec.interimResults = true; this.rec.lang = this.lang;
    // Act on each spoken word exactly once: interim results give speed, finals give accuracy.
    const acted = new Map<number, number>();   // result index → number of commands already acted on
    this.rec.onresult = (e: any) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const words = String(r[0].transcript).trim().split(/\s+/).filter(Boolean);
        const done = acted.get(i) ?? 0;
        let count = done;
        for (let w = done; w < words.length; w++) {
          const m = matchCommand(words[w]);
          // The last interim word may still change — act on it only if it is already a clear match.
          if (!r.isFinal && w === words.length - 1 && !(m && m.conf >= 0.85)) break;
          if (m) this.hear(words[w]);
          count = w + 1;
        }
        if (r.isFinal) { acted.delete(i); } else acted.set(i, count);
      }
    };
    this.rec.onend = () => { if (this.rec) try { this.rec.start(); } catch { /* already started */ } };
    try { this.rec.start(); } catch { /* ignore */ }
  }
  stop() { const r = this.rec; this.rec = null; try { r?.stop(); } catch { /* ignore */ } clearInterval(this.holdTimer); }
  onIntent(cb: (i: Intent) => void) { this.cb = cb; }
}
