/** Discovery, controls, channel choice, calibration, settings, stickers, my bird, about. Other screens are re-exported below. */
import type { App } from "../main";
import { h, toast, fmt } from "./dom";
import { barChart } from "./charts";
import { useChannel, type Channel, type Settings } from "./settings";
import {
  AbilityDiscovery, PROMPTS, PACES, MIN_AMP, type Pace, assignControls, type ControlMapping, type DiscoveryResult, type PhaseInfo, type Prompt,
} from "../adapt/abilityDiscovery";
import { SIGNALS, SIGNAL_META, type SignalName } from "../adapt/signals";
import { percentile } from "../adapt/calibration";
import type { SourceFrame } from "../input/providers/signalSource";
import { icon, ic } from "./icons";
import { drawFaceDots } from "./faceDots";
import { ENGINE_LABEL } from "../input/speechListener";
import { T, UI, PROMPT_TEXT, STICKER_TEXT, tr, type Line } from "../i18n";
import { STICKERS, BIRD_PALETTES, loadProgress, paletteLocked } from "./progress";
import { backBtn, card as cardBtn, choice, modeL, screen, stepper, u } from "./common";
import { controlsSpeech, flyButton, practiceArea } from "./practice";
import { activePlayer, updatePlayer } from "../data/profiles";
import { saveDiscovery } from "../data/discoveries";

export { menu, play, mycontrols, progress, system, levels, players } from "./dashboard";
export { practice, finetune, coop } from "./practice";
export { match, turn, compare } from "./challenge";
export { results, leaderboard, report, bodies } from "./reports";


// ------------------------------------------------------------------ Ability Discovery
export function discovery(app: App) {
  const wrap = screen();
  wrap.append(backBtn(app), h("h2.title", {}, u(app, "discTitle")));
  const P = PACES[app.s.pace];
  const secs = Math.round((PROMPTS.length * 2 * (P.rest + P.move)) / 1000);
  // 1) Before we start: tips + pace. Starting from a button press also unlocks audio and speech.
  const paceSeg = h("div.seg", { role: "group", "aria-label": "Pace" });
  const renderPace = () => {
    paceSeg.innerHTML = "";
    (["standard", "relaxed"] as Pace[]).forEach((pc) => paceSeg.append(h("button" + (app.s.pace === pc ? ".on" : ""), {
      onclick: () => { app.s.pace = pc; app.saveSettings(); app.show("discovery"); },
    }, pc === "standard" ? u(app, "paceStd") : u(app, "paceRelaxed"))));
  };
  renderPace();
  const intro = h("div.panel", { style: { width: "min(680px,100%)", textAlign: "center" } },
    h("p", { style: { fontSize: "1.15rem" }, lang: app.s.lang }, u(app, "discAbout", { s: secs })),
    h("ul.tips", {},
      h("li", {}, h("span", { html: icon("bolt", 20) }), u(app, "tipLight")),
      h("li", {}, h("span", { html: icon("head", 20) }), u(app, "tipCam")),
      h("li", {}, h("span", { html: icon("relax", 20) }), u(app, "tipRelax")),
      h("li", {}, h("span", { html: icon("eye", 20) }), u(app, "tipPrivate")),
    ),
    paceSeg,
    h("div.menu", { style: { gridTemplateColumns: "1fr", marginTop: "14px" } },
      h("button.btn.primary", { onclick: () => { intro.remove(); start(); } }, ic("spark"), u(app, "ready"))),
  );
  wrap.append(intro);
  return wrap;

  async function start() {
    const status = h("p.sub", {}, "Starting your camera…");
    wrap.append(status);
    try { await app.ensureSource(); }
    catch {
      status.textContent = "";
      wrap.append(h("div.panel", { style: { maxWidth: "620px", textAlign: "center" } },
        h("h3", {}, "I couldn't open the camera"),
        h("p", {}, "That's okay — you can still play. Allow camera access (the camera icon in the address bar) and try again, or choose another way to play: one switch, keyboard, voice or audio-first."),
        h("div.row", {}, h("button.btn", { onclick: () => app.show("discovery") }, "Try again"), h("button.btn", { onclick: () => app.show("manual") }, "Other ways to play")),
      ));
      return;
    }
    status.remove();
    run();
  }

  function run() {
    const lang = app.s.lang;
    const disc = new AbilityDiscovery(app.s.pace);
    const icn = h("div.prompt-icon", { html: icon("kite", 84) });
    const text = h("div.prompt-text", { role: "status", "aria-live": "assertive" }, tr(T.getReady, lang));
    const phase = h("span.phase.rest", {}, "READY");
    const saw = h("div.saw", { "aria-hidden": "true" }, "");
    const prog = h("i");
    const count = h("p.note", {}, "");
    const cam = h("div.cam-wrap", { title: "Only face dots are shown — your camera image is never displayed or stored" });
    const overlay = h("canvas.dots", { width: 480, height: 360, role: "img", "aria-label": "Face dots preview" }) as HTMLCanvasElement;
    cam.append(overlay);
    drawFaceDots(overlay, undefined, false);
    const bars = h("div.sig-bars", { role: "img", "aria-label": "Live face signal strengths" });
    const rows = new Map<SignalName, { el: HTMLElement; bar: HTMLElement; val: HTMLElement }>();
    for (const sg of SIGNALS) {
      const bar = h("i"), val = h("span.val", {}, "0");
      const el = h("div.sig", {}, h("span", {}, SIGNAL_META[sg].label), h("div.bar", {}, bar), val);
      rows.set(sg, { el, bar, val }); bars.append(el);
    }
    wrap.append(h("div.disc", {},
      h("div", {}, h("div.panel.prompt-card", {}, icn, text, phase, saw, h("div.progress", {}, prog), count), h("div", { style: { height: "14px" } }), cam),
      h("div.panel", {}, h("h3", { style: { marginTop: 0 } }, u(app, "sees")), h("p.note", {}, u(app, "seesNote")), bars),
    ));

    const restSum: Record<string, number> = {}, restN: Record<string, number> = {}, span: Record<string, number> = {};
    let started = false, lastKey = "", introDone = false, faceSince = 0, startAt = 0, sawShown = 0;
    let seenThisMove = false, judge = false;
    // The bird explains what will happen. Every sentence is on screen too, and all of it can be skipped.
    let skipped = false, wake = () => {};
    const skip = h("button.btn.small", { onclick: () => { skipped = true; app.narrator.stop(); wake(); skip.remove(); }, "data-say": "skip" }, u(app, "guideSkip"));
    count.after(skip);
    const explain = async () => {
      icn.innerHTML = icon("bird", 84); phase.textContent = "LISTEN";
      for (const line of [T.guideHello, T.guideMoves, T.guideResult]) {
        if (skipped || app.liveSignalsCb !== onFrame) break;
        text.textContent = tr(line, lang);
        const read = app.narrator.enabled ? 400 : 1200 + tr(line, lang).length * 45;
        await Promise.all([app.say(line), new Promise<void>((ok) => { wake = ok; setTimeout(ok, read); })]);
      }
      introDone = true; skip.remove(); phase.textContent = "READY"; icn.innerHTML = icon("kite", 84);
    };

    function onFrame(f: SourceFrame) {
      const now = performance.now();
      drawFaceDots(overlay, f.landmarks, f.face);
      if (!f.face) {
        faceSince = 0;
        if (started) disc.noFace(now);
        if (introDone && (!started || now - sawShown > 1500)) text.textContent = tr(T.noFace, lang);
        return;
      }
      // 2) Countdown only once the face has been steady for 1 s AND the intro has been spoken.
      if (!started) {
        if (!faceSince) faceSince = now;
        if (introDone && now - faceSince > 1000 && !startAt) { startAt = now + 3000; app.audio.discoveryBeep(false); }
        if (startAt) {
          const left = Math.ceil((startAt - now) / 1000);
          text.textContent = left > 0 ? tr(T.startingIn, lang, { n: left }) : tr(T.now, lang);
          if (now >= startAt) { started = true; disc.start(now); }
        } else if (introDone) text.textContent = tr(T.getReady, lang);
      }
      if (started) {
        const ph = disc.phase(now);
        disc.push(f.signals, now);
        if (ph.done) { finish(); return; }
        const p = PROMPTS[ph.prompt];
        const key = `${ph.prompt}-${ph.rep}-${ph.kind}`;
        if (key !== lastKey) { lastKey = key; onPhase(ph, p); }
        prog.style.width = `${ph.totalProgress * 100}%`;
        count.textContent = u(app, "moveOf", { n: ph.prompt + 1, m: PROMPTS.length });
        rows.forEach((r, sg) => r.el.classList.toggle("expected", p.expects.includes(sg)));
        if (ph.kind === "rest" && ph.elapsedInPhase > 400) for (const sg of SIGNALS) { restSum[sg] = (restSum[sg] ?? 0) + (f.signals[sg] ?? 0); restN[sg] = (restN[sg] ?? 0) + 1; }
      }
      let expectedMoved = false;
      const ph = started ? disc.phase(now) : null;
      for (const sg of SIGNALS) {
        const v = f.signals[sg] ?? 0, mu = restN[sg] ? restSum[sg] / restN[sg] : v;
        const d = v - mu;
        span[sg] = Math.max(span[sg] ?? (sg.startsWith("head") ? 15 : 0.5), Math.abs(d));
        const n = Math.max(-1, Math.min(1, d / span[sg]));
        const r = rows.get(sg)!;
        r.bar.style.left = n < 0 ? `${50 + n * 50}%` : "50%";
        r.bar.style.width = `${Math.abs(n) * 50}%`;
        r.val.textContent = sg.startsWith("head") ? `${v.toFixed(0)}°` : v.toFixed(2);
        const asked = ph && (ph.kind === "move" ? ph.prompt : ph.elapsedInPhase < 400 ? Math.max(0, ph.prompt * 2 + ph.rep - 1) >> 1 : -1);
        if (ph && started && asked! >= 0 && (ph.kind === "move" || judge) && PROMPTS[asked!].expects.includes(sg) && Math.abs(d) > MIN_AMP[sg]) expectedMoved = true;
      }
      // 3) Immediate, positive feedback when the asked-for movement is seen.
      if (expectedMoved) seenThisMove = true;
      if (expectedMoved && now - sawShown > 900) { sawShown = now; saw.textContent = "✓ " + tr(T.sawIt, lang); saw.classList.remove("pop"); void saw.offsetWidth; saw.classList.add("pop"); }
      // Tell the player (kindly) when the asked-for movement wasn't seen, also counting a late start.
      if (judge && ph && ph.kind === "rest" && ph.elapsedInPhase >= 400) {
        judge = false;
        if (!seenThisMove) { saw.textContent = "• " + u(app, "notSeen"); saw.classList.remove("pop"); void saw.offsetWidth; saw.classList.add("pop"); app.caption(u(app, "notSeen"), "warn"); }
      }
    }
    app.liveSignalsCb = onFrame;
    explain();

    function onPhase(ph: PhaseInfo, p: Prompt) {
      const line = PROMPT_TEXT[p.id][ph.rep];
      if (ph.kind === "rest") {
        // Nothing is named yet: a player who starts early would spoil the resting measurement.
        judge = !(ph.prompt === 0 && ph.rep === 0);
        phase.className = "phase rest"; phase.textContent = tr(T.relax, lang).toUpperCase();
        icn.innerHTML = icon("relax", 84);
        text.textContent = tr(T.calibRelax, lang);
        app.audio.discoveryBeep(false);                       // also tells a player with closed eyes to open them
      } else {
        seenThisMove = false;
        phase.className = "phase move"; phase.textContent = tr(T.now, lang).replace("!", "").toUpperCase();
        icn.textContent = p.axis === "x" ? (ph.rep ? "→" : "←") : p.axis === "y" ? (ph.rep ? "↓" : "↑") : p.icon;
        text.textContent = tr(line, lang);
        app.say(line);
      }
    }

    function finish() {
      app.liveSignalsCb = null;
      const res = disc.analyse();
      app.audio.warmupDone();
      const found = res.mapping.mode !== "none";
      if (found) {
        // Exactly what was measured becomes this player's controls, until they choose to change it.
        app.s.channel = "face";
        app.setMapping(res.mapping);
        saveDiscovery(activePlayer().id, res);
        app.s.faceMenus = true; app.s.scanMenus = res.mapping.mode === "scan";
        app.saveSettings();
      }
      const told = app.say(found ? [T.discDone, ...controlsSpeech(res.mapping), T.guidePractice] : T.discNone);
      if (found) app.unlockSticker("discovery");
      app.setupMenuInputs();                       // the face now drives the menus too
      app.show("controls", res, disc.faceRatio, app.narrator.enabled ? told : undefined);
    }
  }
}

// ------------------------------------------------------------------ Your Controls card
export function controls(app: App, res: DiscoveryResult | null, faceRatio = 1, told?: Promise<unknown>) {
  const m = res ? res.mapping : app.s.mapping;
  const wrap = screen();
  wrap.append(backBtn(app));
  if (!m || m.mode === "none") {
    wrap.append(h("div.panel.controls-card", {},
      h("h2.title", {}, "Let's find another way"),
      h("p", {}, "I couldn't find a face movement that was reliable enough this time. Light and camera angle matter a lot, so try adding a lamp in front of you. You can also try the relaxed pace, the quick head setup, or play with one switch, keyboard, voice or audio-first — the game is designed for all of them."),
      faceRatio < 0.75 ? h("p.warn-box", {}, `I could only see your face ${Math.round(faceRatio * 100)}% of the time.`) : null,
      h("p.note", {}, app.s.mappings.face ? "Your earlier controls are still saved." : ""),
      h("div.menu", {},
        h("button.btn", { onclick: () => { app.s.pace = "relaxed"; app.saveSettings(); app.show("discovery"); } }, ic("restart"), "Try again (relaxed pace)"),
        h("button.btn", { onclick: () => app.show("calib", "head") }, ic("head"), "Quick head setup"),
        ...([["switch", "switch", "chSwitch"], ["voice", "mic", "chVoice"], ["audio", "speaker", "chAudio"]] as const).map(([ch, i, k]) => h("button.btn", { onclick: () => pickChannel(app, ch) }, ic(i), u(app, k))),
        h("button.btn", { onclick: () => app.show("manual") }, ic("sliders"), "Other ways to play")),
    ));
    return wrap;
  }
  const card = h("div.panel.controls-card", {},
    h("h2.title", {}, u(app, "yourControls")),
    faceRatio < 0.75 ? h("p.warn-box", {}, `I could only see your face ${Math.round(faceRatio * 100)}% of the time. For better results, add light in front of you, raise the camera to eye level, and redo the warm-up.`) : null,
    h("div.mode", {}, modeL(app, m.mode)),
    practiceArea(app, told),
    h("p.note", {}, m.mode === "full3d" ? "Three independent signals found → full 3D flight." : m.mode === "lanes2d" ? "Two signals → steer between lanes; height is automatic." : "One reliable signal → lanes light up in turn; use it to choose."),
    h("div.menu.one", {},
      flyButton(app),
    ),
    h("div.row", { style: { marginTop: "10px" } },
      h("button.btn.small", { onclick: () => app.show("discovery") }, ic("restart", 20), u(app, "redo")),
      h("button.btn.small", { onclick: () => app.startLevel(0, "free") }, ic("bird", 20), "Test my controls"),
      h("button.btn.small", { onclick: () => app.show("finetune") }, ic("gear", 20), "Fine-tune"),
      res ? h("button.btn.small", { onclick: () => override(app, m, res, card) }, ic("sliders", 20), u(app, "adjust")) : null,
      activePlayer().showCard ? null : h("button.btn.small", { onclick: (e: Event) => { updatePlayer(activePlayer().id, { showCard: true }); (e.currentTarget as HTMLElement).remove(); toast(`Card added for ${activePlayer().name}. It stays on this device.`, "good"); }, title: "Shows your nickname and controls on “Same game, different bodies”, on this device only" }, ic("people", 20), "Add my card"),
    ),
  );
  wrap.append(card);
  if (res) {
    const c = h("canvas", { style: { width: "100%", height: "260px" }, role: "img" }) as HTMLCanvasElement;
    wrap.append(h("div", { style: { height: "16px" } }), h("div.panel", { style: { width: "min(720px,100%)" } },
      h("h3", { style: { marginTop: 0 } }, "How your signals scored"),
      h("p.note", {}, "Score = log(1+controllability F) × repeatability R × onset speed. Gold = usable. ", `${res.samples} samples in ${(res.durationMs / 1000).toFixed(0)} s.`),
      c,
      scoreTable(res),
    ));
    requestAnimationFrame(() => barChart(c, [...res.scores].sort((a, b) => b.score - a.score).slice(0, 10).map((s) => ({
      label: SIGNAL_META[s.name].label, value: s.score, color: s.usable ? "#ffd166" : "#5a5790", note: s.twoWay ? "↔" : "",
    }))));
  }
  return wrap;
}

function scoreTable(res: DiscoveryResult) {
  const top = [...res.scores].sort((a, b) => b.score - a.score).slice(0, 8);
  return h("details", {}, h("summary", { style: { cursor: "pointer", margin: "8px 0" } }, "Show the numbers"),
    h("table.t", {}, h("tr", {}, ...["Signal", "F", "R", "Onset", "Score", "Two-way", "Best prompt"].map((x) => h("th", {}, x))),
      ...top.map((s) => h("tr", {}, h("td", {}, SIGNAL_META[s.name].label), h("td", {}, fmt(s.F, 1)), h("td", {}, fmt(s.R, 2)), h("td", {}, fmt(s.onset, 2)), h("td", {}, fmt(s.score, 2)), h("td", {}, s.twoWay ? "yes" : "–"), h("td", {}, s.bestPrompt)))));
}

function override(app: App, m: ControlMapping, res: DiscoveryResult | null, card: HTMLElement) {
  const usable = res ? res.scores.filter((s) => s.usable).map((s) => s.name) : SIGNALS.slice();
  const opt = (sel: string | undefined) => (["(automatic)", ...usable] as string[]).map((s) => h("option", { value: s, selected: s === sel }, s === "(automatic)" ? s : SIGNAL_META[s as SignalName].label));
  const axisSig = (a: ControlMapping["x"]) => (a && a.kind !== "pair" ? a.signal : undefined);
  const sx = h("select.text", { "aria-label": "Steer left/right" }, ...opt(axisSig(m.x))) as HTMLSelectElement;
  const sy = h("select.text", { "aria-label": "Height" }, ...opt(axisSig(m.y))) as HTMLSelectElement;
  const sa = h("select.text", { "aria-label": "Boost" }, ...opt(m.action?.signal)) as HTMLSelectElement;
  card.querySelector(".ovr")?.remove();
  card.append(h("div.ovr", { style: { textAlign: "left", marginTop: "12px" } },
    h("div.set", {}, h("label", {}, "Steer ←→"), sx), h("div.set", {}, h("label", {}, "Height"), sy), h("div.set", {}, h("label", {}, "Boost"), sa),
    h("button.btn", { style: { marginTop: "10px" }, onclick: () => {
      if (!res) return;
      // Re-run assignment with only the chosen signals marked usable (player override).
      const pick = new Set([sx.value, sy.value, sa.value].filter((v) => v !== "(automatic)"));
      if (!pick.size) return;
      const scores = res.scores.map((s) => ({ ...s, usable: s.usable && (pick.has(s.name) || !pick.size) }));
      const nm = assignControls(scores, res.correlations, app.s.blinkMs);
      nm.source = "manual";
      app.setMapping(nm);
      app.show("controls", res);
      toast("Controls updated", "good");
    } }, "Apply"),
  ));
}

// ------------------------------------------------------------------ manual channel choice
/** Switch to a channel and open its "Your controls" card (or its short setup). */
export async function pickChannel(app: App, ch: Channel) {
  if (ch === "head" || ch === "eyes") { app.show("calib", ch); return; }
  useChannel(app.s, ch);
  app.s.audioFirst = ch === "audio";
  if (ch === "audio") { app.s.beacons = true; app.s.narration = true; }
  app.s.scanMenus = ch === "switch"; app.s.faceMenus = false;
  app.saveSettings();
  if (ch === "voice" && !app.s.voiceControl) await app.setVoiceControl(true);
  app.setupMenuInputs();
  app.show("practice");
}

export function manual(app: App) {
  const opt = (ch: Channel, iconName: string, title: string, sub: string, say?: string) => cardBtn(iconName, title, sub, () => pickChannel(app, ch), { cls: app.s.channel === ch ? ".on" : "", say });
  const ready = (ch: "head" | "eyes") => { if (app.s.mappings[ch]) return h("button.btn.small", { onclick: () => { useChannel(app.s, ch); app.s.faceMenus = true; app.s.audioFirst = false; app.s.scanMenus = app.s.mapping?.mode === "scan"; app.saveSettings(); app.ensureSource().then(() => app.setupMenuInputs()).catch(() => toast("Camera unavailable", "warn")).finally(() => app.show("practice")); } }, `Use my saved ${ch} setup`); return null; };
  return screen(backBtn(app), h("h2.title", {}, u(app, "choose")), h("p.sub", {}, u(app, "everyChannel")),
    h("div.menu", {},
      opt("head", "head", u(app, "chHead"), u(app, "chHeadSub"), "head"),
      opt("eyes", "eye", u(app, "chEyes"), u(app, "chEyesSub"), "eyes"),
      opt("voice", "mic", u(app, "chVoice"), "Say “left”, “right”, “up”, “down”, “boost” or “pause”"),
      opt("switch", "switch", u(app, "chSwitch"), u(app, "chSwitchSub"), "switch"),
      opt("keys", "gamepad", u(app, "chKeys"), u(app, "chKeysSub"), "keyboard|gamepad"),
      opt("audio", "speaker", u(app, "chAudio"), u(app, "chAudioSub"), "audio")),
    h("div.row", { style: { marginTop: "14px" } }, ready("head"), ready("eyes")));
}

// ------------------------------------------------------------------ guided calibration (head / eyes)
export function calib(app: App, ch: "head" | "eyes") {
  const wrap = screen();
  const text = h("div.prompt-text", { role: "status", "aria-live": "assertive" }, "Starting camera…");
  const prog = h("i");
  const dots = h("canvas.dots", { width: 480, height: 360, role: "img", "aria-label": "Face dots preview" }) as HTMLCanvasElement;
  drawFaceDots(dots, undefined, false);
  wrap.append(backBtn(app, "manual"), h("h2.title", {}, ch === "head" ? "Quick head calibration" : "Eyes-only setup"),
    h("div.panel.prompt-card", { style: { width: "min(560px,100%)" } }, text, h("div.progress", {}, prog),
      h("div.cam-wrap", { style: { marginTop: "14px" } }, dots)));
  const L = app.s.lang;
  const steps: [string, Line][] = ch === "head"
    ? [["centre", T.calibCentre], ["left", PROMPT_TEXT.turn[0]], ["right", PROMPT_TEXT.turn[1]], ["up", PROMPT_TEXT.nod[0]], ["down", PROMPT_TEXT.nod[1]], ["blink", PROMPT_TEXT.blink[0]]]
    : [["centre", T.calibEyes], ["left", PROMPT_TEXT.eyes[0]], ["right", PROMPT_TEXT.eyes[1]], ["blink", PROMPT_TEXT.blink[0]]];
  // The instruction is spoken first; the end of each step is what counts.
  const STEP_MS = app.s.pace === "relaxed" ? 4400 : 3200, MEASURE_MS = 1100;
  const data: Record<string, { yaw: number[]; pitch: number[]; gaze: number[]; blink: number[] }> = {};
  app.ensureSource().then(() => {
    const t0 = performance.now() + 2500;
    let lastIdx = -1;
    app.say(T.calibIntro);
    app.liveSignalsCb = (f) => {
      const now = performance.now();
      drawFaceDots(dots, f.landmarks, f.face);
      if (now < t0) { text.textContent = tr(T.getReady, L); return; }
      const idx = Math.floor((now - t0) / STEP_MS);
      if (idx >= steps.length) { app.liveSignalsCb = null; done(); return; }
      if (idx !== lastIdx) { lastIdx = idx; text.textContent = tr(steps[idx][1], L); app.say(steps[idx][1]); app.audio.discoveryBeep(true); }
      prog.style.width = `${((now - t0) / (STEP_MS * steps.length)) * 100}%`;
      if (!f.face || now - t0 - idx * STEP_MS < STEP_MS - MEASURE_MS) return;
      const d = (data[steps[idx][0]] ??= { yaw: [], pitch: [], gaze: [], blink: [] });
      d.gaze.push(f.signals.gazeH ?? 0);
      d.yaw.push(f.signals.headYaw ?? 0); d.pitch.push(f.signals.headPitch ?? 0);
      d.blink.push(Math.min(f.signals.blinkL ?? 0, f.signals.blinkR ?? 0));
    };
  }).catch(() => { text.textContent = "Camera unavailable — please allow camera access or pick another channel."; });
  return wrap;

  function done() {
    const med = (a: number[]) => percentile([...a].sort((x, y) => x - y), 0.5);
    const c = data.centre ?? { yaw: [0], pitch: [0], gaze: [0], blink: [0] };
    const side = (k: "yaw" | "gaze" | "pitch", at: string) => (data[at] ? med(data[at][k]) - med(c[k]) : 0);
    const sd = (a: number[]) => { const m = a.reduce((x, y) => x + y, 0) / Math.max(1, a.length); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length)); };
    const noTurn = ch === "head" && (side("yaw", "left") * side("yaw", "right") >= 0 || Math.min(Math.abs(side("yaw", "left")), Math.abs(side("yaw", "right"))) < MIN_AMP.headYaw);
    const bl = data.blink?.blink ?? [0.8];
    // A setup that saw no face or no blink would give controls that cannot work: say so instead.
    if (!data.centre || noTurn || med(bl) - med(c.blink) < 0.2) {
      text.textContent = data.centre && noTurn ? "I didn't see your head turn both ways. Let's try again, or pick another way to play." : data.centre ? "I didn't see a long blink. Let's try again, or pick another way to play." : "I couldn't see your face. Check the light and the camera, then try again.";
      wrap.append(h("div.row", { style: { marginTop: "14px" } }, h("button.btn", { onclick: () => app.show("calib", ch) }, "Try again"), h("button.btn", { onclick: () => app.show("manual") }, "Other ways to play")));
      return;
    }
    const cMu = med(c.blink), cSd = sd(c.blink);
    const action = { signal: "blinkR" as SignalName, restMu: cMu, restSd: cSd, amp: Math.max(0.3, med(bl) - cMu), holdMs: app.s.blinkMs, both: true };
    const sides = (a: number, b: number) => ({ ampLo: Math.max(3, -Math.min(a, b)), ampHi: Math.max(3, Math.max(a, b)) });
    let m: ControlMapping;
    if (ch === "head") {
      const yc = med(c.yaw), pc = med(c.pitch);
      const a1x = med(data.left?.yaw ?? [yc - 10]) - yc, ax = Math.max(Math.abs(a1x), Math.abs(med(data.right?.yaw ?? [yc + 10]) - yc), 3);
      const a1y = med(data.up?.pitch ?? [pc + 8]) - pc, ay = Math.max(Math.abs(a1y), Math.abs(med(data.down?.pitch ?? [pc - 8]) - pc), 3);
      m = { mode: "full3d", source: "manual", createdAt: Date.now(),
        x: { kind: "bidir", signal: "headYaw", restMu: yc, amp: ax, sign: a1x < 0 ? 1 : -1, ...sides(med(data.left?.yaw ?? [yc - ax]) - yc, med(data.right?.yaw ?? [yc + ax]) - yc) },
        y: { kind: "bidir", signal: "headPitch", restMu: pc, amp: ay, sign: a1y > 0 ? 1 : -1, ...sides(med(data.up?.pitch ?? [pc + ay]) - pc, med(data.down?.pitch ?? [pc - ay]) - pc) }, action };
    } else {
      // Eyes steer when left and right can be told apart clearly; otherwise lanes light up and the blink chooses.
      const l = side("gaze", "left"), r = side("gaze", "right"), noise = sd(c.gaze);
      const clear = l * r < 0 && Math.min(Math.abs(l), Math.abs(r)) >= Math.max(MIN_AMP.gazeH, 4 * noise);
      m = clear ? { mode: "lanes2d", source: "manual", createdAt: Date.now(), action, x: { kind: "bidir", signal: "gazeH", restMu: med(c.gaze), restSd: noise, amp: (Math.abs(l) + Math.abs(r)) / 2, sign: l < 0 ? 1 : -1, ampLo: Math.abs(Math.min(l, r)), ampHi: Math.max(l, r) } }
        : { mode: "scan", source: "manual", createdAt: Date.now(), action };
    }
    app.s.channel = ch;                        // each face channel keeps its own controls
    app.setMapping(m);
    app.s.audioFirst = false; app.s.faceMenus = true; app.s.scanMenus = m.mode === "scan";
    app.saveSettings();
    toast("Calibrated to your range of movement", "good");
    app.setupMenuInputs();
    app.say(T.calibDone);
    app.show("practice");
  }
}

// ------------------------------------------------------------------ settings
let settingsTab = "Seeing";
export function settings(app: App) {
  const s = app.s, save = () => app.saveSettings();
  const toggle = (k: keyof Settings, label: string, sub = "", after?: () => void) => {
    const b = h("button.toggle", { role: "switch", "aria-checked": String(!!s[k]), "aria-label": label }) as HTMLButtonElement;
    b.onclick = () => { (s as any)[k] = !s[k]; b.setAttribute("aria-checked", String(!!s[k])); save(); after?.(); };
    return h("div.set", {}, h("label", {}, label, sub ? h("small", {}, sub) : null), b);
  };
  const num = (k: "textScale" | "volume" | "music" | "speed" | "assist" | "blinkMs" | "scanMs" | "voiceRate", label: string, min: number, max: number, step: number, unit = "", sub = "") => stepper(label, () => s[k], (v) => { s[k] = v; save(); }, { min, max, step, unit, sub, show: unit === "%" ? (v) => `${Math.round(v * 100)}%` : undefined });
  const pick = <V,>(label: string, sub: string, opts: [V, string][], get: () => V, set: (v: V) => void) => h("div.set", {}, h("label", {}, label, h("small", {}, sub)), choice(label, opts, get, (v) => { set(v); save(); }));
  const url = h("input.text", { value: s.engineUrl, "aria-label": "Edge Engine address", style: { width: "220px" } }) as HTMLInputElement;
  url.onchange = () => { s.engineUrl = url.value.trim(); app.edge.baseUrl = s.engineUrl; save(); };
  const gpu = app.world.gpuName.replace(/ANGLE \(|\)$/g, "").slice(0, 48);
  const tabs: Record<string, () => (HTMLElement | null)[]> = {
    Seeing: () => [
      toggle("contrast", "High contrast", "Bold outlines on obstacles, stronger colours"), toggle("colorSafe", "Colour-blind-safe palette"),
      num("textScale", "text size", 0.9, 1.6, 0.1, "×"), toggle("reducedMotion", "Reduced motion", "No screen shake, slow motion or sliding screens"), toggle("ghosts", "Ghost birds", "Your best flight, or the other players in a Challenge, fly along"), toggle("shake", "Camera shake", "A small shake when you bump something"),
      toggle("photosafe", "No flashing (photosensitivity-safe)", "Lightning becomes a slow dim pulse"), toggle("glow", "Glow effects", "Soft light around lamps (high quality only)"),
      pick<Settings["graphics"]>("Graphics quality", `Auto picks the lighter level on Intel UHD/HD graphics${gpu ? ` · ${gpu}` : ""}`, [["auto", "Auto"], ["high", "High"], ["low", "Light"]], () => s.graphics, (v) => { s.graphics = v; })],
    Hearing: () => [
      toggle("captions", "Captions for every sound"), toggle("narration", "Spoken narration"), toggle("audioFirst", "Audio-first mode", "Dims the picture; sound and narration guide you"), toggle("beacons", "3D sound beacons", "Hear where the next diya is (headphones help)"),
      num("volume", "volume", 0, 1, 0.05, "%"), num("music", "music", 0, 1, 0.05, "%"), num("voiceRate", "speaking speed", 0.8, 1.2, 0.05, "×", "1 = as recorded"),
      h("div.set", {}, h("label", {}, "Narrator", h("small", {}, app.narrator.hasPack() ? "Recorded Indian English voice, works offline" : "Recorded voice not found, using this device's voice")), h("button.btn.small", { onclick: () => app.say(T.testVoice) }, ic("speaker", 20), "Test voice"))],
    Moving: () => [
      num("speed", "game speed", 0.5, 1.5, 0.05, "×"), num("assist", "aim assist", 0, 2, 0.1, "×", "How strongly lamps are pulled to you"), toggle("ddaLocked", "Lock difficulty", "Turn off adaptive difficulty"), toggle("unlockAll", "Unlock every sky", "Journey skies open in any order"),
      num("blinkMs", "long-blink length", 250, 900, 25, " ms", "Natural blinks are shorter and are ignored"), num("scanMs", "scan time", 600, 3000, 100, " ms", "How long each lane or button stays lit"),
      toggle("scanMenus", "Scan menus", "Buttons light up in turn; your switch chooses", () => app.setupMenuInputs()),
      toggle("restSuggestions", "Rest suggestions", "Suggests a break when your control signal weakens. Not a medical measure"),
      pick<Pace>("Warm-up pace", "Relaxed gives more time for each move", [["standard", "Standard"], ["relaxed", "Relaxed"]], () => s.pace, (v) => { s.pace = v; })],
    Voice: () => [
      h("div.set", {}, h("label", {}, "Voice control", h("small", {}, app.listener.engine ? `Using: ${ENGINE_LABEL[app.listener.engine]}` : "Works offline. Press V to turn it on or off")), (() => { const b = h("button.toggle", { role: "switch", "aria-checked": String(s.voiceControl), "aria-label": "Voice control" }); b.onclick = async () => { await app.setVoiceControl(!s.voiceControl); if (app.screen === "settings") app.show("settings"); }; return b; })()),
      pick<Settings["voiceMode"]>("When to listen", "Push to talk: hold V (or the switch key you set). Wake word: start with “Pankh”", [["always", "Always"], ["ptt", "Push to talk"], ["wake", "Wake word"]], () => s.voiceMode, (v) => { s.voiceMode = v; app.applyVoiceMode(); }),
      toggle("showNumbers", "Show numbers on buttons", "Say a number to press that button"),
      h("p.note", {}, "Say any button name, “next”, “select”, “back”, “show numbers”, “scroll down” or “voice off”. While flying: left, right, up, down, boost, pause.")],
    Engine: () => [
      toggle("preferEdge", "Prefer the Edge Engine", "Use OpenVINO on this Intel PC when it's running"), h("div.set", {}, h("label", {}, "Edge Engine address"), url),
      h("div.set", {}, h("label", {}, "Share code for caregivers"), h("span.chip", {}, app.api.player?.share_code ?? "Offline, not created yet")),
      h("div.set", {}, h("label", {}, "Forget my controls", h("small", {}, "Deletes the movements saved for this player")), h("button.btn.small", { onclick: () => { s.mappings = {}; app.stopCamera(); app.s.channel = "keys"; app.setMapping(null); s.scanMenus = false; save(); toast("Controls reset"); } }, "Reset controls"))],
  };
  if (!tabs[settingsTab]) settingsTab = "Seeing";
  return screen(backBtn(app), h("h2.title", {}, u(app, "settings")), choice("Settings group", Object.keys(tabs).map((t) => [t, t === "Engine" ? "Engine & privacy" : t]), () => settingsTab, (t) => { settingsTab = t; app.show("settings"); }),
    h("div.panel.set-panel", {}, ...tabs[settingsTab]()));
}

// ------------------------------------------------------------------ about
export function about(app: App) {
  return screen( backBtn(app),
    h("div.panel", { style: { maxWidth: "860px", lineHeight: 1.55 } },
      h("h2.title", {}, "About PANKH"),
      h("p", {}, "PANKH (“wings”) is a 3D flight game built for Game for Good 2026 · Track 1 · AccessQuest: Gaming Without Barriers. Instead of asking players to fit a controller, a short warm-up (under a minute) discovers which face movements each person controls reliably and builds their personal control scheme — an application of ability-based design (Wobbrock et al., 2011) to real-time games."),
      h("h3", {}, "Where the AI is — honestly"),
      h("ul", {},
        h("li", {}, h("b", {}, "Neural (pretrained): "), "face landmarks & blendshapes (MediaPipe Face Landmarker in the browser; the same models run through OpenVINO™ in the Edge Engine on the Intel® Core™ Ultra NPU), Whisper speech commands via OpenVINO GenAI, and a small offline speech model (Vosk) built into the game."),
        h("li", {}, h("b", {}, "Statistical / control: "), "Ability Discovery (Fisher-ratio controllability, repeatability, onset, independence), range-of-motion calibration, 1€ filtering, deliberate-blink timing, dynamic difficulty (target 70% success), rest suggestions, motion-aware inference scheduling. We do not call these “deep learning”.")),
      h("h3", {}, "Privacy"),
      h("p", {}, "Camera and microphone are processed on this device. No frame or audio is stored or sent anywhere. The server receives only a nickname, your control settings and numeric play metrics (score, range-of-motion span, reaction time, difficulty). If neither offline recogniser can start, the browser's own speech recognition is used; it may send audio to an online service, and the game shows when it is active."),
      h("h3", {}, "Not a medical device"),
      h("p", {}, "PANKH can make movement practice more engaging and shows play metrics. It does not diagnose or treat anything."),
      h("h3", {}, "Limitations"),
      h("ul", {}, h("li", {}, "Face tracking works less well in low light — add a lamp in front of you."), h("li", {}, "Very limited facial movement (e.g. late-stage ALS) may need eye-tracking hardware — one-switch mode works with any assistive switch.")),
      h("h3", {}, "Credits & licences"),
      h("p.note", {}, "Three.js (MIT) · MediaPipe Tasks Vision & Face Landmarker model (Apache-2.0) · OpenVINO™, OpenVINO GenAI, NNCF (Apache-2.0) · Whisper (MIT) · Vosk and its small Indian-English model (Apache-2.0) · AI4Bharat Indic Parler-TTS (Apache-2.0) · Nunito font (OFL) · PANKH source: MIT."),
    ));
}

// ------------------------------------------------------------------ sticker book
export function stickers(app: App) {
  const prog = loadProgress();
  const got = Object.keys(prog.stickers).length;
  return screen( backBtn(app),
    h("h2.title", {}, u(app, "stickers")),
    h("p.sub", {}, u(app, "collected", { n: got, m: STICKERS.length, d: prog.diyas, f: prog.freed })),
    h("div.stickers", {}, ...STICKERS.map((st) => {
      const on = !!prog.stickers[st.id];
      const tx = STICKER_TEXT[st.id], L = app.s.lang;
      const name = tx ? tr(tx.name, L) : st.name, desc = tx ? tr(tx.desc, L) : st.desc;
      return h("div.sticker" + (on ? ".on" : ""), { style: { "--c": st.color }, lang: L, "aria-label": `${name}: ${desc}. ${on ? "Collected" : "Not yet"}` },
        h("div.sticker-face", { html: icon(st.icon, 44) }), h("b", {}, name), h("small", {}, on ? desc : `${tr(UI.notYet, L)} · ${desc}`));
    })),
  );
}

// ------------------------------------------------------------------ my bird
export function mybird(app: App) {
  const name = h("input.text", { value: app.s.birdName, maxlength: 16, "aria-label": "Your bird's name" }) as HTMLInputElement;
  name.onchange = () => { app.s.birdName = name.value.trim() || "Pankh"; app.saveSettings(); };
  const ideas = ["Pankh", "Tara", "Moti", "Chanda", "Mithu", "Sona", "Badal"];
  const idea = h("button.btn.small", { onclick: () => { name.value = ideas[(ideas.indexOf(name.value) + 1) % ideas.length]; name.onchange!(new Event("change")); } }, "Suggest a name");
  const grid = h("div.palettes");
  const render = () => {
    grid.innerHTML = "";
    BIRD_PALETTES.forEach((p, i) => { const locked = paletteLocked(i, app.s.unlockAll); grid.append(h("button.palette" + (app.s.birdPalette === i ? ".on" : ""), { disabled: !!locked,
      onclick: () => { app.s.birdPalette = i; app.saveSettings(); app.bird.setPalette(app.world.scene, p.colors); render(); },
      "aria-label": `${p.name} colours`, "aria-pressed": String(app.s.birdPalette === i),
    }, h("span.swatches", {}, ...p.colors.map((c) => h("i", { style: { background: "#" + c.toString(16).padStart(6, "0") } }))), p.name, locked ? h("small", {}, locked) : null)); });
  };
  render();
  return screen( backBtn(app),
    h("h2.title", {}, u(app, "myBird")),
    h("p.sub", {}, u(app, "birdNote")),
    h("div.panel", { style: { width: "min(640px,100%)" } },
      h("div.set", {}, h("label", {}, u(app, "name")), h("div.row", {}, name, idea)),
      grid),
  );
}
