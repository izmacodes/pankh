/** Small building blocks shared by every screen, so spacing, wording and voice names stay consistent. */
import type { App } from "../main";
import { h } from "./dom";
import { ic } from "./icons";
import { describeMapping, type ControlMapping } from "../adapt/abilityDiscovery";
import { CHANNEL_TEXT, MODE_TEXT, ROLE_TEXT, SIGNAL_TEXT, UI, tr } from "../i18n";

/** Translate a player-facing UI string into the chosen language. */
export const u = (app: App, key: keyof typeof UI, vars: Record<string, string | number> = {}) => tr(UI[key], app.s.lang, vars);
/** Localized "Your Controls" rows, mode and channel names. */
export const describeL = (app: App, m: ControlMapping) => describeMapping(m, (k, sig) => { const l = sig ? SIGNAL_TEXT[k] : ROLE_TEXT[k]; return l ? tr(l, app.s.lang) : k; });
export const modeL = (app: App, mode: string) => tr(MODE_TEXT[mode], app.s.lang);
export const channelL = (app: App, ch: string) => tr(CHANNEL_TEXT[ch], app.s.lang);

export const screen = (...kids: Parameters<typeof h>[2][]) => h("div.page", {}, ...kids);
export const backBtn = (app: App, to?: Parameters<App["show"]>[0]) => h("button.btn.small.back", { onclick: () => app.back(to), "aria-label": u(app, "back") }, "← " + u(app, "back"));

/** A big card button. `say` adds short spoken names. */
export function card(iconName: string, title: string, sub: string | null, onclick: () => void, o: { cls?: string; say?: string; disabled?: boolean } = {}) {
  return h("button.btn" + (o.cls ?? ""), { onclick, "data-say": o.say, disabled: o.disabled }, ic(iconName), h("span", {}, title, sub ? h("small", {}, sub) : null));
}

/** Who plays with what, in a few words: "Head turn · Eyebrows · Long blink". */
export function controlsSummary(app: App): string {
  const m = app.s.mapping, ch = app.s.channel;
  if ((ch === "face" || ch === "head" || ch === "eyes") && m && m.mode !== "none") return m.mode === "scan" ? describeL(app, m).find((r) => /choose/i.test(r.role))?.how ?? channelL(app, ch) : describeL(app, m).map((r) => r.how).filter((x) => !/automatic/i.test(x)).join(" · ");
  return channelL(app, ch);
}
export const hasControls = (app: App) => !["face", "head", "eyes"].includes(app.s.channel) || (!!app.s.mapping && app.s.mapping.mode !== "none");

/** A value with − and + buttons, so sliders also work by switch, voice, head and eyes. */
export function stepper(label: string, get: () => number, set: (v: number) => void, o: { min: number; max: number; step: number; unit?: string; sub?: string; show?: (v: number) => string }) {
  const show = o.show ?? ((v: number) => `${+v.toFixed(2)}${o.unit ?? ""}`);
  const out = h("output", {}, show(get()));
  const range = h("input", { type: "range", min: o.min, max: o.max, step: o.step, value: String(get()), "aria-label": label }) as HTMLInputElement;
  const apply = (v: number) => { const x = +Math.max(o.min, Math.min(o.max, Math.round(v / o.step) * o.step)).toFixed(3); set(x); range.value = String(x); out.textContent = show(x); };
  range.oninput = () => apply(Number(range.value));
  return h("div.set", {}, h("label", {}, label, o.sub ? h("small", {}, o.sub) : null),
    h("div.stepper", {}, h("button.btn.small", { onclick: () => apply(get() - o.step), "aria-label": `Less ${label}` }, "−"), range, h("button.btn.small", { onclick: () => apply(get() + o.step), "aria-label": `More ${label}` }, "+"), out));
}

/** One-of-many choice as buttons (every option can be clicked, scanned or spoken). */
export function choice<V>(label: string, options: [V, string][], get: () => V, set: (v: V) => void) {
  const seg = h("div.seg", { role: "group", "aria-label": label });
  const draw = () => { seg.replaceChildren(...options.map(([v, l]) => h("button" + (get() === v ? ".on" : ""), { onclick: () => { set(v); draw(); (seg.children[options.findIndex((o) => o[0] === v)] as HTMLElement)?.focus(); }, "aria-pressed": String(get() === v) }, l))); };
  draw();
  return seg;
}
