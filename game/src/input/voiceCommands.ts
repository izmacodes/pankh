/** Constrained English voice-command lexicon with Levenshtein matching. */
export type VoiceCmd = "left" | "right" | "up" | "down" | "boost" | "pause" | "go";

export const LEXICON: Record<VoiceCmd, string[]> = {
  left:  ["left", "lift", "laft", "lef"],
  right: ["right", "write", "rite", "ride"],
  up:    ["up", "upper", "upward"],
  down:  ["down", "dawn", "downward"],
  boost: ["boost", "booster", "boast", "fast", "faster", "fly", "zoom"],
  pause: ["pause", "stop", "wait"],
  go:    ["go", "start", "resume", "play", "continue"],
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
export function matchCommand(text: string, minConf = 0.75): { cmd: VoiceCmd; conf: number; word: string } | null {
  const words = normalise(text).split(" ").filter(Boolean);
  let best: { cmd: VoiceCmd; conf: number; word: string } | null = null;
  for (const w of words) {
    for (const [cmd, forms] of Object.entries(LEXICON) as [VoiceCmd, string[]][]) {
      for (const f of forms) {
        // Short words must be exact: "what" is one letter from "wait", "lets" from "left",
        // and a different first sound is a different word: "light" is not "right".
        const conf = w === f ? 1 : Math.min(w.length, f.length) < 5 || w[0] !== f[0] ? 0 : 1 - levenshtein(w, f) / Math.max(w.length, f.length);
        // Ties prefer steering/boost over "go"/"pause" ("go left" means left).
        if (!best || conf > best.conf || (conf === best.conf && PRIORITY[cmd] < PRIORITY[best.cmd])) best = { cmd, conf, word: w };
      }
    }
  }
  return best && best.conf >= minConf ? best : null;
}
