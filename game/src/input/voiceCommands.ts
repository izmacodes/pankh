/** Constrained voice-command lexicon (English + Hindi) with Levenshtein matching. */
export type VoiceCmd = "left" | "right" | "up" | "down" | "boost" | "pause" | "go";

export const LEXICON: Record<VoiceCmd, string[]> = {
  left:  ["left", "lift", "laft", "baayen", "bayen", "baaye", "baen", "बाएं", "बाएँ", "बायें"],
  right: ["right", "write", "rite", "daayen", "dayen", "daaye", "dain", "दाएं", "दाएँ", "दायें"],
  up:    ["up", "upper", "upar", "oopar", "ooper", "ऊपर", "उपर"],
  down:  ["down", "dawn", "neeche", "niche", "neechay", "नीचे"],
  boost: ["boost", "fast", "faster", "udo", "udd", "uddo", "ud", "fly", "उड़ो", "उड़", "उडो"],
  pause: ["pause", "stop", "ruko", "rukko", "wait", "रुको"],
  go:    ["go", "start", "chalo", "resume", "play", "चलो"],
};

const PRIORITY: Record<VoiceCmd, number> = { left: 0, right: 0, up: 0, down: 0, boost: 1, pause: 2, go: 3 };

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

export function normalise(text: string) {
  return text.toLowerCase().replace(/[.,!?;:"'()]/g, " ").replace(/\s+/g, " ").trim();
}

/** Returns the best command and a confidence 0..1, or null when nothing is close enough. */
export function matchCommand(text: string, minConf = 0.6): { cmd: VoiceCmd; conf: number; word: string } | null {
  const words = normalise(text).split(" ").filter(Boolean);
  let best: { cmd: VoiceCmd; conf: number; word: string } | null = null;
  for (const w of words) {
    for (const [cmd, forms] of Object.entries(LEXICON) as [VoiceCmd, string[]][]) {
      for (const f of forms) {
        const conf = 1 - levenshtein(w, f) / Math.max(w.length, f.length);
        // Ties prefer steering/boost over "go"/"pause" ("go left" means left).
        if (!best || conf > best.conf || (conf === best.conf && PRIORITY[cmd] < PRIORITY[best.cmd])) best = { cmd, conf, word: w };
      }
    }
  }
  return best && best.conf >= minConf ? best : null;
}
