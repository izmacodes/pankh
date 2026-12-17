/** "Your controls" before flying: every control with a live meter that lights up when it is used. */
import type { App } from "../main";
import { h } from "./dom";
import { ic } from "./icons";
import { backBtn, channelL, describeL, modeL, screen, stepper, u, choice } from "./common";
import type { ReadIntent } from "../input/intentBus";
import { describeSwitch } from "../input/providers/switchScan";
import { ACTION_SAY, HEIGHT_SAY, STEER_SAY, T, type Line } from "../i18n";
import { ACTION_LEVEL } from "../adapt/mapping";
import type { ControlMapping } from "../adapt/abilityDiscovery";
import type { Channel } from "./settings";

export const PRACTICE_MS = 10_000;
const FACE = ["face", "head", "eyes"];

/** The player's own controls in spoken sentences: "Turn your head to steer. Close your eyes for a moment to boost." */
export function controlsSpeech(m: ControlMapping): Line[] {
  const kind = (s: string) => (s.startsWith("blink") ? "blink" : s.startsWith("brow") ? "brow" : s.startsWith("smile") ? "smile" : s);
  if (m.mode === "scan") return [T.howScan];
  const x = m.x, y = m.y, out: Line[] = [];
  if (x) out.push(STEER_SAY[x.kind === "pair" ? (x.pos.startsWith("brow") ? "brows" : "smiles") : x.signal] ?? STEER_SAY.headYaw);
  out.push(y && y.kind !== "pair" ? HEIGHT_SAY[kind(y.signal)] ?? HEIGHT_SAY.other : T.autoHeight);
  if (m.action) out.push(ACTION_SAY[kind(m.action.signal)] ?? ACTION_SAY.other);
  return out;
}
export interface ControlRow { id: string; role: string; how: string; level: (i: ReadIntent) => number; }

/** The controls of a channel, each with a 0…1 "is it being used" reading. Also used for the hints in flight. */
export function controlRows(app: App, ch: Channel = app.s.channel): ControlRow[] {
  const dir = (id: string, role: string, how: string, f: (i: ReadIntent) => number): ControlRow => ({ id, role, how, level: (i) => Math.max(0, Math.min(1, f(i))) });
  const act = (i: ReadIntent) => (i.action ? 1 : app.face?.lastOut?.actionLevel ?? 0);
  const x = (i: ReadIntent) => i.step?.[0] || i.steer[0], y = (i: ReadIntent) => i.step?.[1] || i.steer[1];
  const m = app.s.mapping;
  if (ch === "face" || ch === "head" || ch === "eyes") {
    if (!m) return [];
    const d = describeL(app, m), how = (re: RegExp) => d.find((r) => re.test(r.role))?.how ?? "";
    const pause = dir("pause", "Pause", `Hold your action for ${m.action?.signal.startsWith("blink") ? 2 : 3} seconds`, (i) => (i.pause ? 1 : 0));
    if (m.mode === "scan") return [dir("boost", "Choose the lit lane", how(/choose/i), act), pause];
    return [dir("left", "Steer left", how(/steer/i), (i) => -x(i)), dir("right", "Steer right", how(/steer/i), (i) => x(i)),
      ...(m.y ? [dir("up", "Fly up", how(/height/i), (i) => y(i)), dir("down", "Fly down", m.y.kind === "unidir" ? "Relax" : how(/height/i), (i) => -y(i))] : []),
      ...(m.action ? [dir("boost", "Boost", how(/boost/i), act), pause] : [])];
  }
  if (ch === "switch") return [dir("boost", "Choose the lit lane", describeSwitch(app.s.switchKey), act), dir("pause", "Pause", "Hold it for 1.5 seconds", (i) => (i.pause ? 1 : 0))];
  if (ch === "voice") return [["left", -1, 0], ["right", 1, 0], ["up", 0, 1], ["down", 0, -1]].map(([w, a, b]) => dir(w as string, `Fly ${w}`, `Say “${w}”`, (i) => (i.step && i.step[0] === a && i.step[1] === b ? 1 : 0)))
    .concat(dir("boost", "Boost", "Say “boost”", (i) => (i.action ? 1 : 0)), dir("pause", "Pause", "Say “pause”", (i) => (i.pause ? 1 : 0)));
  const audio = ch === "audio";
  return [dir("left", "Steer left", "← or A · stick left", (i) => -x(i)), dir("right", "Steer right", "→ or D · stick right", (i) => x(i)),
    ...(audio ? [] : [dir("up", "Fly up", "↑ or W · stick up", (i) => y(i)), dir("down", "Fly down", "↓ or S · stick down", (i) => -y(i))]),
    dir("boost", "Boost", "Space · gamepad A", (i) => (i.action || i.actionHeld ? 1 : 0)), dir("pause", "Pause", "P or Esc · gamepad Start", (i) => (i.pause ? 1 : 0))];
}
/** One line for the bottom of the screen while flying. */
export const controlHint = (app: App, ch?: Channel) => controlRows(app, ch).filter((r) => r.id !== "right" && r.id !== "down").map((r) => `${r.role.replace(/ left$| up$/, "").replace("Fly", "Height")}: ${r.how}`).join("  ·  ");

/**
 * Rows with live meters. For ten seconds the controls only light up; after that they drive the menu again.
 * `after`: something the bird is still explaining; the ten seconds start when it ends or is skipped.
 */
export function practiceArea(app: App, after?: Promise<unknown>): HTMLElement {
  const rows = controlRows(app);
  const els = rows.map((r) => { const bar = h("i"); return { r, bar, peak: 0, el: h("div.ctl", { "data-ctl": r.id }, h("span.ctl-role", {}, r.role), h("b", {}, r.how), h("span.ctl-meter", {}, bar), h("span.ctl-ok", { "aria-hidden": "true" }, "✓")) }; });
  const timer = h("i"), note = h("p.note", { role: "status" }, "");
  const again = h("button.btn.small", { onclick: () => begin() }, ic("restart", 20), "Practise again");
  let until = Infinity;
  const begin = () => { skip.remove(); until = performance.now() + PRACTICE_MS; app.practising = true; setTimeout(() => (document.activeElement as HTMLElement | null)?.blur(), 0); els.forEach((e) => e.el.classList.remove("used")); note.textContent = "Try each control now. It lights up when it works."; };
  const skip = h("button.btn.small", { onclick: () => { app.narrator.stop(); begin(); }, "data-say": "skip" }, "Skip to practice");
  const face = FACE.includes(app.s.channel), cam = h("p.note", { role: "status" }, "");
  // The meters need the camera. It starts here because the player asked to try their controls.
  if (face && app.s.mapping && !app.face) {
    const at = app.screen; cam.textContent = "Starting your camera…"; until = Infinity; app.practising = true;
    after = Promise.all([after, app.ensureSource().then(() => { cam.textContent = ""; if (app.screen === at) app.configureInputs(app.s.channel); }).catch(() => { cam.textContent = "The camera is not available. Allow it, or choose another way to play."; })]);
  }
  app.practiceCb = (i, now) => {
    for (const e of els) {
      const v = e.r.level(i);
      e.peak = Math.max(v, e.peak - 0.04);
      e.bar.style.transform = `scaleX(${e.peak.toFixed(2)})`;
      const lit = e.peak > 0.6;
      if (lit !== e.el.classList.contains("lit")) e.el.classList.toggle("lit", lit);
      if (lit) e.el.classList.add("used");
    }
    if (app.practising) {
      timer.style.transform = `scaleX(${Math.max(0, Math.min(1, (until - now) / PRACTICE_MS))})`;
      if (now >= until) { app.practising = false; timer.style.transform = "scaleX(0)"; note.textContent = els.every((e) => e.el.classList.contains("used") || e.r.id === "pause") ? "Everything works. You're ready to fly!" : "Ready when you are. Practise again as often as you like."; }
    }
  };
  const el = h("div.practice", {}, h("div.ctls", {}, ...els.map((e) => e.el)), h("div.practice-time", { "aria-hidden": "true" }, timer), note, cam, h("div.row", {}, again));
  if (after) { app.practising = true; note.textContent = "Try them as you listen. Each one lights up when you use it."; again.before(skip); after.then(() => { if (el.isConnected && until === Infinity) begin(); }); } else begin();
  return el;
}

/** The main button under a controls card: fly, or back to the Challenge that is being set up. */
export function flyButton(app: App): HTMLElement {
  return app.forMatch ? h("button.btn.primary", { onclick: () => app.show("match"), "data-say": "done|fly" }, ic("people", 30), "Done. Back to the Challenge")
    : h("button.btn.primary", { onclick: () => { app.mode = "journey"; app.show("levels"); }, "data-say": "fly|fly with my controls" }, ic("bird", 30), u(app, "fly"));
}

export function practice(app: App) {
  if (FACE.includes(app.s.channel) && !app.s.mapping) return screen(backBtn(app), h("h2.title", {}, u(app, "yourControls")), h("p.sub", {}, "The warm-up hasn't found your controls yet."), h("div.menu.one", {}, h("button.btn.primary", { onclick: () => app.show("discovery") }, ic("spark", 30), u(app, "discover"))));
  const ch = app.s.channel, scan = ch === "switch" || app.s.mapping?.mode === "scan" && (ch === "face" || ch === "eyes");
  if (!(FACE.includes(ch) && !app.s.mapping)) app.say(ch === "audio" ? [T.practice, T.howAudio] : T.practice);
  return screen(backBtn(app), h("div.panel.controls-card", {},
    h("h2.title", {}, u(app, "yourControls")), h("div.mode", {}, channelL(app, ch) + (app.s.mapping && (ch === "face" || ch === "head") ? ` · ${modeL(app, app.s.mapping.mode)}` : "")),
    practiceArea(app),
    ch === "switch" ? h("div.set", {}, h("label", {}, "My switch", h("small", {}, describeSwitch(app.s.switchKey))), h("div.row", {}, h("button.btn.small", { onclick: () => app.learnSwitch() }, "Set my switch"), app.s.switchKey ? h("button.btn.small", { onclick: () => { app.s.switchKey = ""; app.saveSettings(); app.setupMenuInputs(); app.show("practice"); } }, "Use any switch") : null)) : null,
    scan ? stepper("scan time", () => app.s.scanMs, (v) => { app.s.scanMs = v; app.saveSettings(); }, { min: 600, max: 3000, step: 100, show: (v) => `${(v / 1000).toFixed(1)} s`, sub: "How long each lane stays lit" }) : null,
    ch === "audio" ? h("div.row", {}, h("button.btn.small", { onclick: () => app.beaconDemo("good") }, ic("speaker", 20), "Hear a diya"), h("button.btn.small", { onclick: () => app.beaconDemo("danger") }, ic("speaker", 20), "Hear a cloud")) : null,
    h("div.menu.one", {}, flyButton(app)),
    h("div.row", {}, h("button.btn.small", { onclick: () => app.startLevel(0, "free") }, ic("relax", 20), "Practice sky"))));
}

/** Fine-tune: the player's own adjustments on top of what was measured. */
export function finetune(app: App) {
  const m = app.s.mapping;
  if (!m) return practice(app);
  const save = () => app.setMapping(app.s.mapping);
  const tune = () => (app.s.mapping!.tune ??= {});
  const axis = (k: "x" | "y", name: string) => [
    stepper(`${name} sensitivity`, () => tune()[k]?.gain ?? 1, (v) => { tune()[k] = { ...tune()[k], gain: v }; save(); }, { min: 0.5, max: 2, step: 0.1, unit: "×", sub: "Higher = a smaller movement is enough" }),
    stepper(`${name} dead zone`, () => tune()[k]?.dead ?? 0, (v) => { tune()[k] = { ...tune()[k], dead: v }; save(); }, { min: 0, max: 0.4, step: 0.05, show: (v) => `${Math.round(v * 100)}%`, sub: "Higher = small wobbles are ignored" })];
  const act = m.mode === "scan" ? "Choose" : "Boost";
  return screen(backBtn(app), h("h2.title", {}, "Fine-tune"), h("p.sub", {}, "Change one thing, then try it. The meters are live."),
    h("div.grid2", {},
      h("div.panel", {}, practiceArea(app)),
      h("div.panel", {}, ...(m.x ? axis("x", "Steer") : []), ...(m.y ? axis("y", "Height") : []),
        ...(m.action ? [
          stepper(`${act} hold time`, () => tune().action?.holdMs ?? (m.action!.signal.startsWith("blink") ? app.s.blinkMs : m.action!.holdMs), (v) => { tune().action = { ...tune().action, holdMs: v }; save(); }, { min: 150, max: 1200, step: 50, unit: " ms", sub: "How long to hold before it counts" }),
          stepper(`${act} strength`, () => tune().action?.level ?? ACTION_LEVEL, (v) => { tune().action = { ...tune().action, level: v }; save(); }, { min: 0.3, max: 0.8, step: 0.05, show: (v) => `${Math.round(v * 100)}%`, sub: "How much of your full movement is needed" })] : []),
        h("div.row", { style: { marginTop: "12px" } }, h("button.btn.small", { onclick: () => { delete app.s.mapping!.tune; save(); app.show("finetune"); } }, ic("restart", 20), "Reset to measured"),
          h("button.btn.small", { onclick: () => app.startLevel(0, "free") }, ic("bird", 20), "Try in a practice sky")))));
}

// ------------------------------------------------------------------ Kite & Charkhi lobby
export function coop(app: App) {
  const s = app.s, faceMap = s.mappings.face?.x ? s.mappings.face : s.mappings.head?.x ? s.mappings.head : null;
  if (s.coopP1 === "face" && !faceMap) s.coopP1 = "keys";
  app.say(T.howCoop);
  app.coopOn = true;
  app.configureInputs("coop");
  if (s.coopP1 === "face" && !app.face) app.ensureSource().then(() => { if (app.screen === "coop") app.configureInputs("coop"); }).catch(() => {});
  const slot = (p: 0 | 1, job: string, inputs: HTMLElement, hint: () => string) => {
    const name = h("input.text", { value: s.coopNames[p], maxlength: 14, "aria-label": `Player ${p + 1} name` }) as HTMLInputElement;
    name.onchange = () => { s.coopNames[p] = name.value.trim() || `Player ${p + 1}`; app.saveSettings(); };
    const bar = h("i"), ready = h("div.ready", { role: "status" }, "Not tested yet"), hintEl = h("p.note", {}, hint());
    const el = h(`div.panel.slot.p${p + 1}`, { "data-player": String(p + 1) }, h("div.slot-head", {}, h("span.badge", {}, `P${p + 1}`), name), h("h3", {}, job), inputs, hintEl, h("span.ctl-meter", {}, bar), ready);
    return { el, bar, ready, ok: false, peak: 0, hintEl, hint };
  };
  const change = <K extends "coopP1" | "coopP2">(k: K) => (v: typeof s[K]) => { s[k] = v; app.saveSettings(); app.show("coop"); };
  const P1H = { face: () => `Steer with: ${faceMap ? describeL(app, faceMap)[0].how : ""}`, keys: () => "Steer with A and D", gamepad: () => "First gamepad: left stick sideways" };
  const P2H = { keys: () => "↑ and ↓ for height, Space to boost", gamepad: () => `${s.coopP1 === "gamepad" ? "Second" : "First"} gamepad: stick up/down, A to boost`, switch: () => "Hold your switch to climb, let go to glide down, tap to boost", voice: () => "Say up, down or boost" };
  const a = slot(0, "The kite: steers left and right", choice("Player 1 input", [...(faceMap ? [["face", "Face"] as ["face", string]] : []), ["keys", "Keys A / D"], ["gamepad", "Gamepad"]], () => s.coopP1, change("coopP1")), () => P1H[s.coopP1]());
  const b = slot(1, "The charkhi: height and boost", choice("Player 2 input", [["keys", "Keys ↑ ↓ Space"], ["switch", "One switch"], ["voice", "Voice"], ["gamepad", "Gamepad"]], () => s.coopP2, change("coopP2")), () => P2H[s.coopP2]());
  const start = h("button.btn.primary", { onclick: () => { app.coopOn = true; app.mode = "journey"; app.show("levels"); }, "data-say": "choose a sky|start" }, ic("kite", 30), h("span", {}, "Choose a sky together", h("small", {}, "Test both controls first")));
  app.practiceCb = (i) => {
    const act = i.players; if (!act) return;
    [a, b].forEach((x, n) => {
      const v = n === 0 ? Math.abs(act[0].steer) : Math.max(Math.abs(act[1].steer) > 0.5 && s.coopP2 === "switch" && act[1].steer < 0 ? 0 : Math.abs(act[1].steer), act[1].action ? 1 : 0);
      x.peak = Math.max(v, x.peak - 0.04); x.bar.style.transform = `scaleX(${Math.min(1, x.peak).toFixed(2)})`;
      x.el.classList.toggle("lit", x.peak > 0.5);
      if (!x.ok && x.peak > 0.5) { x.ok = true; x.ready.textContent = "✓ Ready"; x.ready.classList.add("on"); app.audio.coopCue((n + 1) as 1 | 2); if (a.ok && b.ok) start.querySelector("small")!.textContent = "Both players are ready!"; }
    });
  };
  return screen(backBtn(app), h("h2.title", {}, "Kite & Charkhi"), h("p.sub", {}, "One player steers the kite, the other holds the string. You win together."),
    h("div.grid2", {}, a.el, b.el),
    h("div.menu.one", {}, start,
      !faceMap ? h("button.btn", { onclick: () => { app.coopOn = false; app.show("discovery"); } }, ic("spark"), "Set up face steering for Player 1") : null));
}
