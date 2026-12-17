/**
 * Turns a spoken phrase into ONE clear decision on the current screen.
 * Order: the exact name of a button → a global word ("back", "next", "show numbers") → part of a
 * name or a small mishearing. Anything else is "none", and two near-equal buttons are "ambiguous":
 * the game then asks instead of guessing, so one button can never trigger another.
 */
import { levenshtein, normalise } from "./voiceCommands";

export type Global = "back" | "menu" | "skip" | "voiceOn" | "next" | "previous" | "select" | "pause" | "resume" | "help" | "showNumbers" | "hideNumbers" | "voiceOff" | "scrollDown" | "scrollUp";
export type Match =
  | { kind: "click"; index: number }
  | { kind: "ambiguous"; a: number; b: number }
  /** Probably this one, but not sure: ask "Did you mean …?" */
  | { kind: "confirm"; index: number }
  | { kind: "global"; name: Global }
  | { kind: "none" };

export const GLOBALS: Record<Global, string[]> = {
  back: ["back", "go back", "close", "exit"],
  menu: ["menu", "main menu", "home", "go home"],
  skip: ["skip", "skip it", "skip this", "skip that"],
  voiceOn: ["voice on", "turn on voice", "turn voice on", "voice control on", "start listening"],
  next: ["next", "next one", "down", "forward", "right"],
  previous: ["previous", "previous one", "back one", "up", "left"],
  select: ["select", "ok", "okay", "choose", "yes", "enter", "open", "this one", "press", "go"],
  pause: ["pause", "stop", "wait"],
  resume: ["resume", "continue", "keep going"],
  help: ["help", "what can i say"],
  showNumbers: ["show numbers", "numbers", "show number"],
  hideNumbers: ["hide numbers", "hide number", "no numbers"],
  voiceOff: ["voice off", "turn off voice", "turn voice off", "voice control off", "stop listening"],
  scrollDown: ["scroll down", "page down"],
  scrollUp: ["scroll up", "page up"],
};

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
export const numberWords = (n: number): string => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : ""));
const SOUNDS_LIKE: Record<string, string> = { won: "one", to: "two", too: "two", tree: "three", for: "four", fore: "four", ate: "eight", sex: "six", tin: "ten" };

/** Lower case, "&" → "and", digits → words, no punctuation or symbols. */
export function clean(text: string): string {
  return normalise(text.replace(/&/g, " and ").replace(/[’']/g, ""))
    .replace(/\d+/g, (d) => (Number(d) < 100 ? numberWords(Number(d)) : d))
    .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

/** A spoken number 1–99 ("twelve", "number 3", "for"), or null. */
export function spokenNumber(text: string): number | null {
  const t = clean(text).replace(/^(?:(?:please|can you|choose|press|click|tap|pick|select|open|take|button|option|number|the) )+/, "").replace(/ please$/, "").split(" ").map((w) => SOUNDS_LIKE[w] ?? w).join(" ");
  for (let n = 1; n < 100; n++) if (numberWords(n) === t) return n;
  return null;
}

const FILLER = /^(?:please |can you |could you |i want to |i want |lets |let us |show me |take me to |take me |bring me to |press |click |tap |open |choose |select |pick |go to |the |my )+|(?: button| please)+$/g;
const THRESHOLD = 0.78, SURE = 0.88, MARGIN = 0.1;

function labelScore(said: string, label: string): number {
  if (!label) return 0;
  if (said === label) return 1;
  const sw = said.split(" "), lw = label.split(" ");
  // The whole name inside a slightly longer phrase.
  if (` ${said} `.includes(` ${label} `) && sw.length <= lw.length + 2) return 0.97;
  // The first words of a longer name ("settings" → "settings and accessibility").
  if (label.startsWith(said + " ") && said.length >= 3) return 0.93;
  // Words from inside a name ("kite" → "Open red kite"). Several such buttons → the game asks.
  if (said.length >= 4 && ` ${label} `.includes(` ${said} `)) return 0.88;
  // Small mishearings. Very short names must be exact: "fly" / "on" are one letter away from too much.
  const a = said.replace(/ /g, ""), b = label.replace(/ /g, "");
  if (Math.min(a.length, b.length) < 5) return 0;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

const KEYWORDS: Record<string, Global> = { next: "next", previous: "previous", select: "select", back: "back", menu: "menu", pause: "pause", resume: "resume", continue: "resume", skip: "skip" };
const SMALL = new Set("please can could would you i we me my to the a an go going take bring move get want like now just lets let us one game bird button page screen it this that here main again and ok okay hey pankh then on".split(" "));
/** A key word said in any everyday phrasing ("can you please go to the next one"). Anything else in the phrase means: not a command. */
export function keyword(text: string): Global | null {
  const words = clean(text).split(" ").filter((w) => !SMALL.has(w));
  return words.length === 1 ? KEYWORDS[words[0]] ?? null : null;
}

/** `labels[i]` lists every accepted name for button i (the visible one first). */
export function matchSpoken(text: string, labels: string[][]): Match {
  const raw = clean(text);
  if (!raw) return { kind: "none" };
  const exact = labels.flatMap((names, i) => (names.some((n) => clean(n) === raw) ? [i] : []));
  if (exact.length === 1) return { kind: "click", index: exact[0] };
  if (exact.length > 1) return { kind: "ambiguous", a: exact[0], b: exact[1] };
  for (const [name, forms] of Object.entries(GLOBALS) as [Global, string[]][]) if (forms.includes(raw)) return { kind: "global", name };

  const said = raw.replace(FILLER, "").trim() || raw;
  const scored = labels.map((names, index) => ({ index, s: Math.max(0, ...names.map((n) => labelScore(said, clean(n)))) })).sort((x, y) => y.s - x.s);
  const [first, second] = scored;
  if (!first || first.s < THRESHOLD) {
    for (const [name, forms] of Object.entries(GLOBALS) as [Global, string[]][]) if (forms.includes(said)) return { kind: "global", name };
    const k = keyword(raw); if (k) return { kind: "global", name: k };
    return { kind: "none" };
  }
  if (first.s < 1 && second && second.s >= THRESHOLD - 0.06 && first.s - second.s < MARGIN) return { kind: "ambiguous", a: first.index, b: second.index };
  if (first.s < SURE) return { kind: "confirm", index: first.index };
  return { kind: "click", index: first.index };
}

/**
 * Did the microphone catch the narrator? True when the phrase is a run of three or more words from a
 * line the game just spoke. Shorter phrases can be a player repeating what they were told to say
 * ("show numbers"), and the microphone is closed while the game speaks anyway.
 */
export function soundsLikeNarrator(text: string, lines: string[]): boolean {
  const t = clean(text), words = t.split(" ");
  if (words.length < 3) return false;
  return lines.some((l) => {
    const line = clean(l); if (` ${line} `.includes(` ${t} `)) return true;
    const spoken = line.split(" "); if (spoken.length < 4) return false;
    let at = 0, hit = 0; for (const w of words) { const k = spoken.indexOf(w, at); if (k >= 0) { hit++; at = k + 1; } }      // same words in the same order, a few misheard
    return hit >= 3 && hit / words.length >= 0.7;
  });
}

/** Phrases the offline recogniser should listen for on this screen ("[unk]" absorbs everything else). */
export function grammarFor(labels: string[][], numbers = 0, extra: string[] = []): string[] {
  const g = new Set<string>(extra.map(clean));
  for (const names of labels) for (const n of names) { const c = clean(n); if (c) g.add(c); }
  for (const forms of Object.values(GLOBALS)) forms.forEach((f) => g.add(f));
  for (let n = 1; n <= numbers; n++) { g.add(numberWords(n)); g.add("number " + numberWords(n)); g.add("choose " + numberWords(n)); }
  ["please", "go to the next one", "take me back", "go to the main menu", "please pause the game", "resume the game"].forEach((p) => g.add(p));
  g.add("[unk]");
  return [...g];
}

/** Ignores the same command repeated within `ms` (one spoken word often arrives twice: partial + final). */
export class CommandGate {
  private last = ""; private at = -Infinity;
  constructor(public ms = 400) {}
  accept(cmd: string, now: number): boolean {
    if (cmd === this.last && now - this.at < this.ms) return false;
    this.last = cmd; this.at = now;
    return true;
  }
}

/** Optional wake word. Recognisers don't know "Pankh", so its usual mishearings count too. */
const WAKE = ["pankh", "pank", "punk", "punkh", "punk", "bunk", "panc", "hey bird"];
export function afterWakeWord(text: string): string | null {
  const t = clean(text);
  for (const w of WAKE) { if (t === w) return ""; if (t.startsWith(w + " ")) return t.slice(w.length + 1); }
  return null;
}
export const WAKE_PHRASES = ["punk", "hey bird"];
