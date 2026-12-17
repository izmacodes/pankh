/** The names of the buttons on screen, as a player would say them. */
import { clean, matchSpoken } from "../input/commandMatcher";

export type NavResult = { kind: "click"; label: string } | { kind: "move"; dir: 1 | -1 } | { kind: "select" } | { kind: "back" } | { kind: "none" };

/** The button's name as it reads on screen. */
export function buttonTitle(el: HTMLElement): string {
  const heading = el.querySelector("h3, h4")?.textContent;                 // sky cards: "1. Dawn Fields"
  const aria = el.getAttribute("aria-label")?.split(".")[0];               // first sentence of the accessible name
  const first = el.querySelector("span:not(.ic)")?.firstChild?.textContent; // menu buttons: the title line
  const raw = heading ?? (aria && aria.length < 40 ? aria : null) ?? first ?? el.textContent ?? "";
  return raw.replace(/^\d+\.\s*/, "").trim();
}

/** Words that a button's visible label is matched against. */
export const buttonLabel = (el: HTMLElement) => clean(buttonTitle(el));

/** Every accepted name: the visible label first, then optional `data-say="settings|options"` short forms. */
export function buttonNames(el: HTMLElement): string[] {
  return [buttonLabel(el), ...(el.dataset.say?.split("|") ?? []).map(clean)].filter((x, i, a) => x && a.indexOf(x) === i);
}

/** Decide what a spoken phrase means for a list of visible labels. */
export function interpret(text: string, labels: string[]): NavResult {
  const m = matchSpoken(text, labels.map((l) => [l]));
  if (m.kind === "click") return { kind: "click", label: labels[m.index] };
  if (m.kind === "global") {
    if (m.name === "next") return { kind: "move", dir: 1 };
    if (m.name === "previous") return { kind: "move", dir: -1 };
    if (m.name === "select" || m.name === "back") return { kind: m.name };
  }
  return { kind: "none" };
}
