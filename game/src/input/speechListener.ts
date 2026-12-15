/**
 * One always-on speech listener for the whole game (browser speech recognition, en-IN).
 * - onWord: each new word once, as early as possible (game commands like "left", "boost").
 * - onFinal: the whole finished phrase (menu navigation, "didn't catch that" feedback).
 * Restarts itself if the browser stops listening.
 */
import { matchCommand } from "./voiceCommands";

export class SpeechListener {
  private rec: any = null;
  active = false;
  onWord: (word: string) => void = () => {};
  onFinal: (text: string) => void = () => {};
  onState: (listening: boolean) => void = () => {};

  static supported() { return !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition); }

  start(lang = "en-IN") {
    if (this.active || !SpeechListener.supported()) return this.active;
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const rec = new SR();
    rec.continuous = true; rec.interimResults = true; rec.lang = lang;
    const acted = new Map<number, number>();
    rec.onresult = (e: any) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const text = String(r[0].transcript).trim();
        const words = text.split(/\s+/).filter(Boolean);
        let count = acted.get(i) ?? 0;
        for (let w = count; w < words.length; w++) {
          const m = matchCommand(words[w]);
          // The last interim word may still change: act on it early only if it's already a clear match.
          if (!r.isFinal && w === words.length - 1 && !(m && m.conf >= 0.85)) break;
          this.onWord(words[w]);
          count = w + 1;
        }
        acted.set(i, count);
        if (r.isFinal) { acted.delete(i); if (text) this.onFinal(text); }
      }
    };
    rec.onend = () => { if (this.active) { try { rec.start(); } catch { /* already running */ } } else this.onState(false); };
    rec.onerror = (ev: any) => { if (ev?.error === "not-allowed" || ev?.error === "service-not-allowed") { this.active = false; this.onState(false); } };
    try { rec.start(); } catch { return false; }
    this.rec = rec; this.active = true; this.onState(true);
    return true;
  }

  stop() { this.active = false; try { this.rec?.stop(); } catch { /* ignore */ } this.rec = null; this.onState(false); }
}
