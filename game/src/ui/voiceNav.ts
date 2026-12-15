/**
 * Voice navigation for every screen: say a button's name ("Journey", "Settings", "Dawn Fields"),
 * or "next" / "previous" / "select" / "back" / "play". Unknown phrases get a short spoken hint.
 */
import { levenshtein, normalise } from "../input/voiceCommands";

export type NavResult = { kind: "click"; label: string } | { kind: "move"; dir: 1 | -1 } | { kind: "select" } | { kind: "back" } | { kind: "none" };

const NEXT = ["next", "down", "forward", "right"];
const PREV = ["previous", "back one", "up", "left"];
const SELECT = ["select", "ok", "okay", "choose", "yes", "enter", "open", "this one", "go", "play", "start", "fly"];
const BACK = ["back", "go back", "menu", "home", "close", "exit"];

/** Words that a button's visible label is matched against. */
export function buttonLabel(el: HTMLElement): string {
  const heading = el.querySelector("h3, h4")?.textContent;                 // sky cards: "1. Dawn Fields"
  const aria = el.getAttribute("aria-label")?.split(".")[0];               // first sentence of the accessible name
  const first = el.querySelector("span:not(.ic)")?.firstChild?.textContent; // menu buttons: the title line
  const raw = heading ?? (aria && aria.length < 40 ? aria : null) ?? first ?? el.textContent ?? "";
  return normalise(raw.replace(/&/g, " and ").replace(/^\d+\.\s*/, "")).replace(/[←→✓↻·☆★]/g, " ").replace(/\s+/g, " ").trim();
}

function similarity(a: string, b: string) {
  if (!a || !b) return 0;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

/** Decide what a spoken phrase means on the current screen. */
export function interpret(text: string, labels: string[]): NavResult {
  const t = normalise(text.replace(/&/g, " and "));
  if (!t) return { kind: "none" };
  const said = t.split(" ");
  // Share of a label's words that were spoken (each word may be slightly misheard).
  const overlap = (l: string) => {
    const ws = l.split(" ").filter((w) => w.length > 2 || l.split(" ").length === 1);
    if (!ws.length) return 0;
    return ws.filter((w) => said.some((x) => similarity(x, w) >= 0.75)).length / ws.length;
  };
  // 1) A button name — best fuzzy match on the whole phrase or a phrase inside it.
  let best = { score: 0, label: "" };
  for (const l of labels) {
    if (!l) continue;
    const s = t.includes(l) ? 1 : l.startsWith(t + " ") ? 0.9 : Math.max(similarity(t, l), l.split(" ").length > 1 ? overlap(l) * 0.95 : 0, ...said.map((w) => (l.split(" ").length === 1 ? similarity(w, l) : 0)));
    if (s > best.score) best = { score: s, label: l };
  }
  if (best.score >= 0.75) return { kind: "click", label: best.label };
  // 2) Navigation words.
  const has = (list: string[]) => list.some((w) => t === w || t.split(" ").includes(w) || t.includes(w + " ") || t.endsWith(" " + w));
  if (has(BACK) && !has(["back one"])) return { kind: "back" };
  if (has(NEXT)) return { kind: "move", dir: 1 };
  if (has(PREV)) return { kind: "move", dir: -1 };
  if (has(SELECT)) return { kind: "select" };
  return { kind: "none" };
}
