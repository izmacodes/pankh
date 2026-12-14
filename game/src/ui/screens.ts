/** All non-gameplay screens. Each returns an element; every control is a big, labelled, scannable button. */
import type { App } from "../main";
import { h, toast, fmt } from "./dom";
import { barChart, lineChart } from "./charts";
import { CHANNEL_LABEL, type Channel, type Settings } from "./settings";
import { LEVELS } from "../core/levels";
import {
  AbilityDiscovery, PROMPTS, PACES, MIN_AMP, type Pace, describeMapping, assignControls, type ControlMapping, type DiscoveryResult, type PhaseInfo, type Prompt,
} from "../adapt/abilityDiscovery";
import { SIGNALS, SIGNAL_META, type SignalName } from "../adapt/signals";
import { percentile } from "../adapt/calibration";
import type { SourceFrame } from "../input/providers/signalSource";
import type { GameMode } from "../core/game";
import { PERSONAS, simulatePersona } from "../adapt/personas";
import { icon, ic } from "./icons";
import { T, UI, BODIES_TEXT, PROMPT_TEXT, LEVEL_TEXT, LANG_LABEL, STICKER_TEXT, SIGNAL_TEXT, ROLE_TEXT, MODE_TEXT, CHANNEL_TEXT, tr, type Lang, type Line } from "../i18n";

/** Translate a player-facing UI string into the chosen language. */
const u = (app: App, key: keyof typeof UI, vars: Record<string, string | number> = {}) => tr(UI[key], app.s.lang, vars);
/** Localized "Your Controls" rows, mode and channel names. */
export const describeL = (app: App, m: ControlMapping) => describeMapping(m, (k, sig) => { const l = sig ? SIGNAL_TEXT[k] : ROLE_TEXT[k]; return l ? tr(l, app.s.lang) : k; });
const modeL = (app: App, mode: string) => tr(MODE_TEXT[mode], app.s.lang);
export const channelL = (app: App, ch: string) => tr(CHANNEL_TEXT[ch], app.s.lang);
import { STICKERS, BIRD_PALETTES, loadProgress } from "./progress";

const LOGO = `<svg viewBox="0 0 480 150" aria-hidden="true"><path d="M240 92 C200 20 110 0 30 100 C110 62 190 66 240 132 C290 66 370 62 450 100 C370 0 280 20 240 92Z" fill="#e08a1e"/><line x1="240" y1="70" x2="240" y2="140" stroke="#232069" stroke-width="5"/><circle cx="240" cy="66" r="9" fill="#fff"/></svg>`;

const backBtn = (app: App, to: Parameters<App["show"]>[0] = "menu") => h("button.btn.small.back", { onclick: () => app.show(to), "aria-label": u(app, "back") }, "← " + u(app, "back"));

// ------------------------------------------------------------------ best scores (local)
const BEST = "pankh.best.v1";
export function loadBest(): Record<number, { stars: number; score: number }> { try { return JSON.parse(localStorage.getItem(BEST) ?? "{}"); } catch { return {}; } }
export function saveBest(level: number, stars: number, score: number) {
  const b = loadBest(); const cur = b[level] ?? { stars: 0, score: 0 };
  b[level] = { stars: Math.max(cur.stars, stars), score: Math.max(cur.score, score) };
  localStorage.setItem(BEST, JSON.stringify(b));
}

// ------------------------------------------------------------------ menu
export function menu(app: App) {
  const m = app.s.mapping;
  const hasMap = !!m && m.mode !== "none";
  const prog = loadProgress();
  const got = Object.keys(prog.stickers).length;
  const B = (iconName: string, title: string, sub: string | null, onclick: () => void, cls = "") =>
    h("button.btn" + cls, { onclick }, ic(iconName), h("span", {}, title, sub ? h("small", {}, sub) : null));
  const langSeg = h("div.seg.lang", { role: "group", "aria-label": "Narration language" });
  (Object.keys(LANG_LABEL) as Lang[]).forEach((l) => langSeg.append(h("button" + (app.s.lang === l ? ".on" : ""), {
    lang: l === "en" ? "en" : l, onclick: () => { app.s.lang = l; app.saveSettings(); app.say(T.welcome); app.show("menu"); },
  }, LANG_LABEL[l])));
  return h("div", { style: { display: "contents" } },
    h("div.logo", { html: LOGO }),
    h("div.logo", {}, h("h1", {}, "PANKH")),
    h("p.tagline", { lang: app.s.lang }, u(app, "tagline")),
    h("div.row", { style: { marginBottom: "10px" } }, h("span.note", { html: icon("globe", 18) }), langSeg),
    h("div.menu", { role: "menu" },
      h("button.btn.primary", { onclick: () => app.show("discovery") }, ic("spark", 30), h("span", {}, u(app, "discover"), h("small", {}, u(app, "discoverSub")))),
      hasMap ? B("card", u(app, "flyMine"), describeL(app, m!).map((r) => r.how).join(" · "), () => { app.s.channel = "face"; app.saveSettings(); app.show("controls", null); }) : null,
      B("sliders", u(app, "choose"), u(app, "chooseSub"), () => app.show("manual")),
      B("kite", u(app, "coop"), u(app, "coopSub"), () => app.show("coop")),
      B("map", u(app, "journey"), `${u(app, "playingWith")}: ${channelL(app, app.s.channel)}`, () => { app.mode = "journey"; app.show("levels"); }),
      B("brush", u(app, "myBird"), `${app.s.birdName} · ${BIRD_PALETTES[app.s.birdPalette]?.name ?? "Saffron"}`, () => app.show("mybird")),
      B("sticker", u(app, "stickers"), u(app, "stickersOf", { n: got, m: STICKERS.length }), () => app.show("stickers")),
      B("people", u(app, "bodies"), u(app, "bodiesSub"), () => app.show("bodies")),
      B("trophy", u(app, "leaderboards"), u(app, "leaderSub"), () => app.show("leaderboard")),
      B("gear", u(app, "settings"), u(app, "settingsSub"), () => app.show("settings")),
      B("bolt", u(app, "engine"), app.edgeUp ? "Edge Engine connected (OpenVINO)" : "Browser AI · connect the Edge Engine", () => app.engine.toggle(true)),
      B("chart", u(app, "report"), null, () => app.show("report")),
      B("info", u(app, "about"), null, () => app.show("about")),
    ),
    h("p.foot", {}, "Keyboard: Tab and Enter · One switch: turn on menu scanning in Settings · ", h("span.kbd", {}, "E"), " engine panel · ", h("span.kbd", {}, "Shift+C"), " captions"),
  );
}

// ------------------------------------------------------------------ Ability Discovery
export function discovery(app: App) {
  const wrap = h("div", { style: { display: "contents" } });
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
    const cam = h("div.cam-wrap");
    const overlay = h("canvas", { width: 320, height: 240 }) as HTMLCanvasElement;
    if (app.source?.video) cam.append(app.source.video);
    else cam.append(h("div.edge-cam", {}, "Edge Engine camera (OpenVINO)"));
    cam.append(overlay);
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
    app.say(T.discIntro).then(() => { introDone = true; });

    app.liveSignalsCb = (f: SourceFrame) => {
      const now = performance.now();
      const ctx = overlay.getContext("2d")!;
      ctx.clearRect(0, 0, overlay.width, overlay.height);
      if (f.landmarks) { ctx.fillStyle = "#5ce1e6"; for (let i = 0; i < f.landmarks.length; i += 2) { ctx.beginPath(); ctx.arc(f.landmarks[i] * 320, f.landmarks[i + 1] * 240, 2.4, 0, 7); ctx.fill(); } }
      if (!f.face) {
        faceSince = 0;
        if (started) disc.noFace(now);
        if (!started || now - sawShown > 1500) text.textContent = tr(T.noFace, lang);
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
        } else text.textContent = tr(T.getReady, lang);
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
        if (ph.kind === "rest" && ph.elapsedInPhase > 250) for (const sg of SIGNALS) { restSum[sg] = (restSum[sg] ?? 0) + (f.signals[sg] ?? 0); restN[sg] = (restN[sg] ?? 0) + 1; }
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
        if (ph && ph.kind === "move" && PROMPTS[ph.prompt].expects.includes(sg) && Math.abs(d) > MIN_AMP[sg]) expectedMoved = true;
      }
      // 3) Immediate, positive feedback when the asked-for movement is seen.
      if (expectedMoved && now - sawShown > 900) { sawShown = now; saw.textContent = "✓ " + tr(T.sawIt, lang); saw.classList.remove("pop"); void saw.offsetWidth; saw.classList.add("pop"); }
    };

    function onPhase(ph: PhaseInfo, p: Prompt) {
      const line = PROMPT_TEXT[p.id][ph.rep];
      if (ph.kind === "rest") {
        // Announce the move during the rest phase, so the player is ready when "Now!" comes.
        phase.className = "phase rest"; phase.textContent = tr(T.getReady, lang).toUpperCase();
        icn.innerHTML = icon("relax", 84);
        text.textContent = tr(line, lang);
        saw.textContent = "";
        app.say(line);
      } else {
        phase.className = "phase move"; phase.textContent = tr(T.now, lang).replace("!", "").toUpperCase();
        icn.textContent = p.icon;
        text.textContent = tr(line, lang);
        app.audio.discoveryBeep(true);
      }
    }

    function finish() {
      app.liveSignalsCb = null;
      const res = disc.analyse();
      app.audio.warmupDone();
      app.setMapping(res.mapping);
      app.s.channel = res.mapping.mode === "none" ? "keys" : "face";
      app.saveSettings();
      app.say(res.mapping.mode === "none" ? T.discNone : T.discDone);
      app.unlockSticker("discovery");
      app.show("controls", res, disc.faceRatio);
    }
  }
}

// ------------------------------------------------------------------ Your Controls card
export function controls(app: App, res: DiscoveryResult | null, faceRatio = 1) {
  const m = app.s.mapping;
  const wrap = h("div", { style: { display: "contents" } });
  wrap.append(backBtn(app));
  if (!m || m.mode === "none") {
    wrap.append(h("div.panel.controls-card", {},
      h("h2.title", {}, "Let's find another way"),
      h("p", {}, "I couldn't find a face movement that was reliable enough this time. Light and camera angle matter a lot, so try adding a lamp in front of you. You can also try the relaxed pace, the quick head setup, or play with one switch, keyboard, voice or audio-first — the game is designed for all of them."),
      faceRatio < 0.75 ? h("p.warn-box", {}, `I could only see your face ${Math.round(faceRatio * 100)}% of the time.`) : null,
      h("div.menu", { style: { gridTemplateColumns: "1fr 1fr" } },
        h("button.btn", { onclick: () => { app.s.pace = "relaxed"; app.saveSettings(); app.show("discovery"); } }, ic("restart"), "Try again (relaxed pace)"),
        h("button.btn", { onclick: () => { app.s.channel = "head"; app.saveSettings(); app.show("calib", "head"); } }, ic("head"), "Quick head setup"),
        h("button.btn", { onclick: () => app.show("manual") }, ic("sliders"), "Other ways to play")),
    ));
    return wrap;
  }
  const card = h("div.panel.controls-card", {},
    h("h2.title", {}, u(app, "yourControls")),
    faceRatio < 0.75 ? h("p.warn-box", {}, `I could only see your face ${Math.round(faceRatio * 100)}% of the time. For better results, add light in front of you, raise the camera to eye level, and redo the warm-up.`) : null,
    h("div.mode", {}, modeL(app, m.mode)),
    ...describeL(app, m).map((r, i) => h("div.map-row", { style: { animationDelay: `${i * 0.15}s` } }, h("span", {}, r.role), h("b", {}, r.how))),
    h("p.note", {}, m.mode === "full3d" ? "Three independent signals found → full 3D flight." : m.mode === "lanes2d" ? "Two signals → steer between lanes; height is automatic." : "One reliable signal → lanes light up in turn; use it to choose."),
    h("div.menu", { style: { gridTemplateColumns: "1fr" } },
      h("button.btn.primary", { onclick: () => { app.s.channel = "face"; app.saveSettings(); app.mode = "journey"; app.show("levels"); } }, ic("bird", 30), u(app, "fly")),
    ),
    h("div.row", { style: { marginTop: "10px" } },
      h("button.btn.small", { onclick: () => app.show("discovery") }, ic("restart", 20), u(app, "redo")),
      res ? h("button.btn.small", { onclick: () => override(app, m, res, card) }, ic("sliders", 20), u(app, "adjust")) : null,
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
export function manual(app: App) {
  const go = () => { app.mode = "journey"; app.show("levels"); };
  const pick = async (ch: Channel) => {
    app.s.channel = ch;
    if (ch === "audio") { app.s.audioFirst = true; app.s.beacons = true; app.s.narration = true; }
    else if (app.s.audioFirst) app.s.audioFirst = false;
    if (ch === "switch") app.s.scanMenus = true;
    app.saveSettings();
    if (ch === "head" || ch === "eyes") { app.show("calib", ch); return; }
    if (ch === "voice") {
      const edgeVoice = app.edgeUp && !!(await app.edge.refreshStatus()).voice;
      if (!edgeVoice && !app.s.browserVoice) { voiceSetup(); return; }
    }
    go();
  };
  const wrap = h("div", { style: { display: "contents" } });
  function voiceSetup() {
    wrap.querySelector(".menu")?.remove();
    wrap.append(h("div.panel.modal", { style: { width: "min(640px,100%)", textAlign: "center" } },
      h("h3", {}, "Choose a speech engine for voice play"),
      h("p", {}, "Private option: start the PANKH Edge Engine with voice on this PC (Whisper via OpenVINO, fully offline)."),
      h("p", {}, "Quick option: your browser's speech recognition. Some browsers send the audio to an online service to understand it."),
      h("div.menu", { style: { gridTemplateColumns: "1fr" } },
        h("button.btn", { onclick: () => { app.s.browserVoice = true; app.saveSettings(); go(); } }, ic("mic"), h("span", {}, "Use my browser's speech recognition", h("small", {}, "Works best in Chrome or Edge, in your chosen language"))),
        h("button.btn", { onclick: () => app.engine.toggle(true) }, ic("bolt"), h("span", {}, "Connect the Edge Engine", h("small", {}, "Run: python engine/main.py --voice"))),
        h("button.btn", { onclick: () => app.show("manual") }, ic("sliders"), "Pick another way to play")),
    ));
  }
  const opt = (ch: Channel, iconName: string, title: string, sub: string) => h("button.btn", { onclick: () => pick(ch) }, ic(iconName), h("span", {}, title, h("small", {}, sub)));
  wrap.append(backBtn(app),
    h("h2.title", {}, u(app, "choose")),
    h("p.sub", {}, u(app, "everyChannel")),
    h("div.menu", {},
      opt("head", "head", u(app, "chHead"), u(app, "chHeadSub")),
      opt("eyes", "eye", u(app, "chEyes"), u(app, "chEyesSub")),
      opt("voice", "mic", u(app, "chVoice"), "English: left, right, boost · हिन्दी: बाएँ, दाएँ, उड़ो · ಕನ್ನಡ: ಎಡ, ಬಲ, ಹಾರು"),
      opt("switch", "switch", u(app, "chSwitch"), u(app, "chSwitchSub")),
      opt("keys", "gamepad", u(app, "chKeys"), u(app, "chKeysSub")),
      opt("audio", "speaker", u(app, "chAudio"), u(app, "chAudioSub")),
    ),
  );
  return wrap;
}

// ------------------------------------------------------------------ guided calibration (head / eyes)
export function calib(app: App, ch: "head" | "eyes") {
  const wrap = h("div", { style: { display: "contents" } });
  const text = h("div.prompt-text", { role: "status", "aria-live": "assertive" }, "Starting camera…");
  const prog = h("i");
  wrap.append(backBtn(app, "manual"), h("h2.title", {}, ch === "head" ? "Quick head calibration" : "Eyes-only setup"),
    h("div.panel.prompt-card", { style: { width: "min(560px,100%)" } }, text, h("div.progress", {}, prog)));
  const L = app.s.lang;
  const steps: [string, Line][] = ch === "head"
    ? [["centre", T.calibCentre], ["left", PROMPT_TEXT.turn[0]], ["right", PROMPT_TEXT.turn[1]], ["up", PROMPT_TEXT.nod[0]], ["down", PROMPT_TEXT.nod[1]], ["blink", PROMPT_TEXT.blink[0]]]
    : [["centre", T.calibEyes], ["blink", PROMPT_TEXT.blink[0]]];
  const STEP_MS = app.s.pace === "relaxed" ? 2800 : 2200;
  const data: Record<string, { yaw: number[]; pitch: number[]; blink: number[] }> = {};
  app.ensureSource().then(() => {
    const t0 = performance.now() + 2500;
    let lastIdx = -1;
    app.say(T.calibIntro);
    app.liveSignalsCb = (f) => {
      const now = performance.now();
      if (now < t0) { text.textContent = tr(T.getReady, L); return; }
      const idx = Math.floor((now - t0) / STEP_MS);
      if (idx >= steps.length) { app.liveSignalsCb = null; done(); return; }
      if (idx !== lastIdx) { lastIdx = idx; text.textContent = tr(steps[idx][1], L); app.say(steps[idx][1]); app.audio.discoveryBeep(true); }
      prog.style.width = `${((now - t0) / (STEP_MS * steps.length)) * 100}%`;
      if (!f.face || now - t0 - idx * STEP_MS < 700) return; // skip reaction time
      const d = (data[steps[idx][0]] ??= { yaw: [], pitch: [], blink: [] });
      d.yaw.push(f.signals.headYaw ?? 0); d.pitch.push(f.signals.headPitch ?? 0);
      d.blink.push(((f.signals.blinkL ?? 0) + (f.signals.blinkR ?? 0)) / 2);
    };
  }).catch(() => { text.textContent = "Camera unavailable — please allow camera access or pick another channel."; });
  return wrap;

  function done() {
    const med = (a: number[]) => percentile([...a].sort((x, y) => x - y), 0.5);
    const c = data.centre ?? { yaw: [0], pitch: [0], blink: [0] };
    const bl = data.blink?.blink ?? [0.8];
    const cMu = c.blink.reduce((a, b) => a + b, 0) / Math.max(1, c.blink.length);
    const cSd = Math.sqrt(c.blink.reduce((a, b) => a + (b - cMu) ** 2, 0) / Math.max(1, c.blink.length));
    const action = { signal: "blinkR" as SignalName, restMu: cMu, restSd: cSd, amp: Math.max(0.3, med(bl) - cMu), holdMs: app.s.blinkMs };
    let m: ControlMapping;
    if (ch === "head") {
      const yc = med(c.yaw), pc = med(c.pitch);
      const a1x = med(data.left?.yaw ?? [yc - 10]) - yc, ax = Math.max(Math.abs(a1x), Math.abs(med(data.right?.yaw ?? [yc + 10]) - yc), 3);
      const a1y = med(data.up?.pitch ?? [pc + 8]) - pc, ay = Math.max(Math.abs(a1y), Math.abs(med(data.down?.pitch ?? [pc - 8]) - pc), 3);
      m = { mode: "full3d", source: "manual", createdAt: Date.now(),
        x: { kind: "bidir", signal: "headYaw", restMu: yc, amp: ax, sign: a1x < 0 ? 1 : -1 },
        y: { kind: "bidir", signal: "headPitch", restMu: pc, amp: ay, sign: a1y > 0 ? 1 : -1 }, action };
    } else m = { mode: "scan", source: "manual", createdAt: Date.now(), action };
    app.setMapping(m);
    app.s.channel = ch;
    app.saveSettings();
    toast("Calibrated to your range of movement", "good");
    app.say(T.calibDone);
    app.mode = "journey"; app.show("levels");
  }
}

// ------------------------------------------------------------------ level select
export function levels(app: App) {
  const best = loadBest();
  const modeSeg = h("div.seg", { role: "group", "aria-label": "Mode" });
  const modes: [GameMode, string][] = [["journey", u(app, "journey")], ["free", u(app, "free")], ["challenge", u(app, "challenge")]];
  const renderSeg = () => { modeSeg.innerHTML = ""; modes.forEach(([m, l]) => modeSeg.append(h("button" + (app.mode === m ? ".on" : ""), { onclick: () => { app.mode = m; renderSeg(); } }, l))); };
  renderSeg();
  return h("div", { style: { display: "contents" } }, backBtn(app),
    h("h2.title", {}, u(app, "chooseSky")),
    h("p.sub", {}, `${channelL(app, app.s.channel)} · `, h("a", { href: "#", style: { color: "var(--teal-2)" }, onclick: (e: Event) => { e.preventDefault(); app.show("manual"); } }, "change")),
    modeSeg,
    h("p.note", {}, app.mode === "journey" ? u(app, "modeJourney") : app.mode === "free" ? u(app, "modeFree") : u(app, "modeChallenge")),
    h("div.grid3", { style: { marginTop: "12px" } }, ...LEVELS.map((L, i) =>
      h("button.level-card." + L.theme, { onclick: () => app.startLevel(i, app.mode), "aria-label": `${L.name}. ${L.subtitle}. Best ${best[L.id]?.stars ?? 0} stars` },
        h("div.stars", {}, "★".repeat(best[L.id]?.stars ?? 0) + "☆".repeat(3 - (best[L.id]?.stars ?? 0))),
        h("h3", {}, `${L.id}. ${L.name}`), h("p", {}, L.subtitle),
        app.s.lang !== "en" ? h("p.note", { style: { color: "#fff" }, lang: app.s.lang }, `${tr(LEVEL_TEXT[L.id].name, app.s.lang)} — ${tr(LEVEL_TEXT[L.id].sub, app.s.lang)}`) : null,
        best[L.id] ? h("p.note", { style: { color: "#fff" } }, `${u(app, "best")} ${best[L.id].score}`) : null))),
  );
}

// ------------------------------------------------------------------ co-op setup
export function coop(app: App) {
  const p2s: [Settings["coopP2"], string][] = [["keys", "Keyboard ↑ ↓ + Space"], ["gamepad", "Gamepad"], ["switch", "One switch"], ["voice", "Voice (up / down / boost)"]];
  const seg = h("div.seg", { role: "group", "aria-label": "Charkhi holder input" });
  const render = () => { seg.innerHTML = ""; p2s.forEach(([v, l]) => seg.append(h("button" + (app.s.coopP2 === v ? ".on" : ""), { onclick: () => { app.s.coopP2 = v; app.saveSettings(); render(); } }, l))); };
  render();
  const hasFace = !!app.s.mapping && app.s.mapping.mode !== "none";
  return h("div", { style: { display: "contents" } }, backBtn(app),
    h("h2.title", {}, h("span", { html: icon("kite", 34) }), " Kite & Charkhi"),
    h("p.sub", { style: { maxWidth: "720px", textAlign: "center" } }, "Inspired by Makar Sankranti: one player flies the kite (steering), the other holds the charkhi — the string spool — controlling height and boost. Each uses whatever channel suits them. You win together, as equals."),
    h("div.grid2", {},
      h("div.panel", {}, h("h3", {}, "Player 1 · the kite (steer left/right)"),
        h("p", {}, hasFace ? `${channelL(app, "face")} — ${describeL(app, app.s.mapping!)[0]?.how ?? ""}` : "Keys A / D"),
        h("div.row", { style: { justifyContent: "flex-start" } },
          h("button.btn.small", { onclick: () => app.show("discovery") }, hasFace ? "Rediscover face controls" : "Discover face controls"))),
      h("div.panel", {}, h("h3", {}, "Player 2 · the charkhi (height + boost)"), seg),
    ),
    h("div.menu", { style: { width: "min(520px,100%)", marginTop: "18px" } },
      h("button.btn.primary", { onclick: async () => {
        app.s.channel = "coop"; app.saveSettings();
        if (hasFace) { try { await app.ensureSource(); } catch { toast("Camera unavailable — Player 1 uses keys A/D", "warn"); } }
        app.mode = "journey"; app.show("levels");
      } }, "Choose a sky together")),
  );
}

// ------------------------------------------------------------------ results
export function results(app: App) {
  const g = app.game;
  if (!g) return menu(app);
  const done = g.state === "complete", stars = g.stars(), s = g.stats;
  const starEls = [0, 1, 2].map((i) => h("span" + (i < stars ? ".on" : ""), { style: { animationDelay: `${0.2 + i * 0.25}s` } }, "★"));
  const ddaC = h("canvas", { style: { width: "100%", height: "150px" }, role: "img" }) as HTMLCanvasElement;
  const rt = s.reactionMs.length ? s.reactionMs.reduce((a, b) => a + b, 0) / s.reactionMs.length : NaN;
  const lat = app.engineStats();
  const lb = h("div", {}, h("p.note", {}, "Loading leaderboard…"));
  const cell = (v: string, l: string) => h("div.metric", {}, h("b", {}, v), h("span", {}, l));
  const panel = h("div.panel", { style: { width: "min(820px,100%)", textAlign: "center" } },
    h("h2.title", {}, done ? u(app, "complete", { sky: tr(LEVEL_TEXT[g.level.id].name, app.s.lang) }) : u(app, "outOfFeathers")),
    h("div.big-stars", { "aria-label": `${stars} of 3 stars` }, ...starEls),
    done ? h("div.postcard." + g.level.theme, { lang: app.s.lang },
      h("div.postcard-stamp", { html: icon(g.level.theme === "sankranti" ? "kite" : g.level.theme === "monsoon" ? "bolt" : g.level.theme === "festival" ? "diya" : "bird", 40) }),
      h("div", {}, h("b", {}, u(app, "postcardFrom", { sky: tr(LEVEL_TEXT[g.level.id].name, app.s.lang) })), h("p", {}, tr(LEVEL_TEXT[g.level.id].postcard, app.s.lang)))) : null,
    h("div.stats-grid", {},
      cell(String(s.score), u(app, "score")), cell(`${s.diyas}/${s.diyasTotal}`, u(app, "diyas")), cell(s.cagesTotal ? `${s.freed}/${s.cagesTotal}` : "–", u(app, "birdsFreed")),
      cell(`${s.rings}/${s.ringsTotal}`, u(app, "rings")), cell(String(s.maxCombo), u(app, "combo")), cell(`${(s.timeMs / 1000).toFixed(0)} s`, u(app, "time")),
      cell(Number.isFinite(rt) ? `${rt.toFixed(0)} ms` : "–", "reaction (approx.)"), cell(lat ? `${lat.latP50.toFixed(0)} ms` : "–", "AI latency p50"),
    ),
    h("h3", {}, u(app, "adapted")),
    h("p.note", {}, "Difficulty (saffron) and your success rate (teal). The dashed line is the 70% success target."),
    ddaC,
    lb,
    h("div.menu", { style: { marginTop: "12px" } },
      done && app.levelIdx < LEVELS.length - 1 ? h("button.btn.primary", { onclick: () => app.startLevel(app.levelIdx + 1, app.mode) }, u(app, "next")) : null,
      h("button.btn", { onclick: () => app.startLevel(app.levelIdx, app.mode) }, ic("restart"), done ? u(app, "again") : u(app, "tryAgain")),
      h("button.btn", { onclick: () => app.show("stickers") }, ic("sticker"), u(app, "stickers")),
      h("button.btn", { onclick: () => app.quitToMenu() }, ic("home"), u(app, "menu")),
    ),
  );
  if (done) setTimeout(() => { if (app.screen === "results") app.say(LEVEL_TEXT[g.level.id].postcard, false); }, 2600);
  requestAnimationFrame(() => {
    const hst = g.dda.history;
    lineChart(ddaC, [{ label: "difficulty", color: "#e08a1e", values: hst.map((x) => x.d) }, { label: "success rate", color: "#5ce1e6", values: hst.map((x) => x.r) }], { min: 0, max: 1, target: 0.7, xLabel: "time →" });
  });
  app.api.leaderboard(g.level.id, app.dbChannel()).then((rows) => {
    lb.innerHTML = "";
    lb.append(h("h3", {}, `Top flyers · ${g.level.name} · ${CHANNEL_LABEL[app.s.channel]}`), rows.length ? leaderTable(rows) : h("p.note", {}, app.api.online ? "Be the first on this board!" : "Offline — your result is saved and will sync later."));
  });
  return h("div", { style: { display: "contents" } }, panel);
}

function leaderTable(rows: { handle: string; score: number; stars: number }[]) {
  return h("table.t", {}, h("tr", {}, h("th", {}, "#"), h("th", {}, "Flyer"), h("th", {}, "Score"), h("th", {}, "Stars")),
    ...rows.map((r, i) => h("tr", {}, h("td", {}, String(i + 1)), h("td", {}, r.handle), h("td", {}, String(r.score)), h("td", {}, "★".repeat(r.stars)))));
}

// ------------------------------------------------------------------ settings
export function settings(app: App) {
  const s = app.s;
  const save = () => app.saveSettings();
  const toggle = (k: keyof Settings, label: string, sub = "") => {
    const b = h("button.toggle", { role: "switch", "aria-checked": String(!!s[k]), "aria-label": label }) as HTMLButtonElement;
    b.onclick = () => { (s as any)[k] = !s[k]; b.setAttribute("aria-checked", String(!!s[k])); save(); };
    return h("div.set", {}, h("label", {}, label, sub ? h("small", {}, sub) : null), b);
  };
  const range = (k: keyof Settings, label: string, min: number, max: number, step: number, unit = "", sub = "") => {
    const out = h("span.note", {}, `${s[k]}${unit}`);
    const i = h("input", { type: "range", min, max, step, value: String(s[k]), "aria-label": label }) as HTMLInputElement;
    i.oninput = () => { (s as any)[k] = Number(i.value); out.textContent = `${i.value}${unit}`; save(); };
    return h("div.set", {}, h("label", {}, label, sub ? h("small", {}, sub) : null), h("div.row", {}, i, out));
  };
  const engUrl = h("input.text", { value: s.engineUrl, "aria-label": "Edge Engine URL", style: { width: "220px" } }) as HTMLInputElement;
  engUrl.onchange = () => { s.engineUrl = engUrl.value.trim(); app.edge.baseUrl = s.engineUrl; save(); };
  return h("div", { style: { display: "contents" } }, backBtn(app),
    h("h2.title", {}, "Settings & accessibility"),
    h("p.sub", {}, "Follows the Game Accessibility Guidelines (basic + intermediate). Everything is saved on this device and to your anonymous profile."),
    h("div.set-grid", {},
      voicePanel(app),
      h("div.panel", {}, h("h3", {}, "Seeing"),
        toggle("contrast", "High contrast", "Bold outlines on obstacles, stronger colours"),
        toggle("colorSafe", "Colour-blind-safe palette"),
        range("textScale", "Text size", 0.9, 1.6, 0.1, "×"),
        toggle("reducedMotion", "Reduced motion", "No screen shake or UI animation"),
        toggle("photosafe", "No flashing (photosensitivity-safe)", "Lightning becomes a slow dim pulse"),
        toggle("glow", "Glow effects", "Soft bloom around lights (only at high quality)"),
        h("div.set", {}, h("label", {}, "Graphics quality", h("small", {}, `Auto picks the lighter level on Intel UHD/HD graphics${app.world.gpuName ? " · GPU: " + app.world.gpuName.replace(/ANGLE \(|\)$/g, "").slice(0, 60) : ""}`)), (() => {
          const sel = h("select.text", { "aria-label": "Graphics quality" }, ...([["auto", "Auto"], ["high", "High"], ["low", "Light (best for older laptops)"]] as const).map(([v, l]) => h("option", { value: v, selected: s.graphics === v }, l))) as HTMLSelectElement;
          sel.onchange = () => { s.graphics = sel.value as Settings["graphics"]; save(); }; return sel; })()),
        toggle("audioFirst", "Audio-first mode", "Dims visuals; 3D beacons + narration guide you")),
      h("div.panel", {}, h("h3", {}, "Hearing & sound"),
        toggle("captions", "Captions for every sound"),
        toggle("narration", "Spoken narration"),
        toggle("beacons", "3D sound beacons", "Hear where the next diya is (headphones help)"),
        range("volume", "Volume", 0, 1, 0.05),
        range("music", "Ambient drone", 0, 1, 0.05)),
      h("div.panel", {}, h("h3", {}, "Moving"),
        range("speed", "Game speed", 0.5, 1.5, 0.05, "×", "50–150%"),
        range("assist", "Aim assist (magnet)", 0, 2, 0.1, "×"),
        toggle("ddaLocked", "Lock difficulty", "Turn off adaptive difficulty"),
        range("blinkMs", "Long-blink length", 250, 900, 25, " ms", "Natural blinks are shorter and are ignored"),
        h("div.set", {}, h("label", {}, "Warm-up pace", h("small", {}, "Relaxed gives more time for each move")), (() => {
          const sel = h("select.text", { "aria-label": "Warm-up pace" }, h("option", { value: "standard", selected: s.pace === "standard" }, "Standard"), h("option", { value: "relaxed", selected: s.pace === "relaxed" }, "Relaxed")) as HTMLSelectElement;
          sel.onchange = () => { s.pace = sel.value as Pace; save(); }; return sel; })()),
        range("scanMs", "Scan speed", 600, 3000, 100, " ms", "Time each lane / menu item stays lit"),
        toggle("scanMenus", "Menu scanning", "Menus step automatically; any action selects"),
        toggle("restSuggestions", "Rest suggestions (experimental)", "Slows the game and suggests a rest when your control signal weakens. Not a medical measure.")),
      h("div.panel", {}, h("h3", {}, "AI engine & privacy"),
        toggle("preferEdge", "Prefer the Edge Engine", "Use OpenVINO on this Intel PC when it's running"),
        h("div.set", {}, h("label", {}, "Edge Engine address"), engUrl),
        toggle("browserVoice", "Browser voice recognition", "Off by default: some browsers send audio online. The Edge Engine's Whisper runs offline."),
        h("div.set", {}, h("label", {}, "Your nickname", h("small", {}, app.api.player ? `Share code for caregivers: ${app.api.player.share_code}` : "Offline — no profile yet")), h("span.chip", {}, app.api.player?.handle ?? "–")),
        h("div.set", {}, h("label", {}, "Forget my controls"), h("button.btn.small", { onclick: () => { app.setMapping(null); s.channel = "keys"; save(); toast("Controls reset"); } }, "Reset"))),
    ),
  );
}

// ------------------------------------------------------------------ leaderboard
export function leaderboard(app: App) {
  let level = 1, channel = app.s.channel as string;
  const box = h("div.panel", { style: { width: "min(720px,100%)" } });
  const lv = h("div.seg", { role: "group", "aria-label": "Level" }), chs = h("div.row");
  const load = async () => {
    lv.innerHTML = ""; LEVELS.forEach((L) => lv.append(h("button" + (level === L.id ? ".on" : ""), { onclick: () => { level = L.id; load(); } }, L.name)));
    chs.innerHTML = ""; (Object.keys(CHANNEL_LABEL) as Channel[]).forEach((c) => chs.append(h("button.btn.small" + (channel === c ? ".on" : ""), { onclick: () => { channel = c; load(); } }, CHANNEL_LABEL[c])));
    box.innerHTML = ""; box.append(h("p.note", {}, "Loading…"));
    const rows = await app.api.leaderboard(level, channel);
    box.innerHTML = "";
    box.append(rows.length ? leaderTable(rows) : h("p.note", {}, app.api.online ? "No scores yet for this channel — fly and claim the top spot!" : "Leaderboards need a connection. Your scores are queued and will sync."));
  };
  load();
  return h("div", { style: { display: "contents" } }, backBtn(app), h("h2.title", {}, "Leaderboards"),
    h("p.sub", {}, "Fair by design: you are ranked only against players using the same control channel."), lv, h("div", { style: { height: "10px" } }), chs, h("div", { style: { height: "14px" } }), box);
}

// ------------------------------------------------------------------ caregiver report
export function report(app: App) {
  const input = h("input.text", { value: app.api.player?.share_code ?? "", placeholder: "8-character share code", "aria-label": "Share code", maxlength: 8 }) as HTMLInputElement;
  const out = h("div", { style: { width: "min(980px,100%)" } });
  const load = async () => {
    out.innerHTML = ""; out.append(h("p.note", {}, "Loading…"));
    try {
      const r = await app.api.report(input.value.trim().toUpperCase());
      out.innerHTML = "";
      const c1 = h("canvas", { style: { width: "100%", height: "180px" }, role: "img" }) as HTMLCanvasElement;
      const c2 = h("canvas", { style: { width: "100%", height: "180px" }, role: "img" }) as HTMLCanvasElement;
      const c3 = h("canvas", { style: { width: "100%", height: "180px" }, role: "img" }) as HTMLCanvasElement;
      out.append(
        h("div.grid3", {},
          h("div.panel", {}, h("h3", {}, "Score per session"), c1),
          h("div.panel", {}, h("h3", {}, "Range of motion (learned span)"), c2),
          h("div.panel", {}, h("h3", {}, "Reaction time (ms, approx.)"), c3)),
        h("div.panel", { style: { marginTop: "16px" } }, h("h3", {}, `${r.handle} · ${r.sessions.length} sessions`),
          h("table.t", {}, h("tr", {}, ...["When", "Sky", "Channel", "Engine", "Score", "Stars", "Done"].map((x) => h("th", {}, x))),
            ...r.sessions.slice(0, 30).map((s: any) => h("tr", {}, h("td", {}, new Date(s.started_at).toLocaleString()), h("td", {}, LEVELS[s.level - 1]?.name ?? s.level), h("td", {}, s.channel), h("td", {}, s.engine), h("td", {}, String(s.score ?? "–")), h("td", {}, "★".repeat(s.stars ?? 0)), h("td", {}, s.completed ? "✓" : "–"))))),
        h("p.note", {}, "Play metrics only — informational, not a diagnosis or a medical measure."),
      );
      requestAnimationFrame(() => {
        const ss = [...r.sessions].reverse();
        lineChart(c1, [{ label: "score", color: "#ffd166", values: ss.map((s: any) => s.score ?? 0) }]);
        lineChart(c2, [{ label: "rom yaw", color: "#5ce1e6", values: r.trends.rom_yaw }, { label: "rom pitch", color: "#e08a1e", values: r.trends.rom_pitch }]);
        lineChart(c3, [{ label: "reaction", color: "#d6336c", values: r.trends.reaction_ms }]);
      });
    } catch { out.innerHTML = ""; out.append(h("p.bad", {}, "No report found for that code (or the server is offline).")); }
  };
  if (input.value) load();
  return h("div", { style: { display: "contents" } }, backBtn(app), h("h2.title", {}, "Caregiver progress report"),
    h("p.sub", { style: { maxWidth: "700px", textAlign: "center" } }, "Shared by code, with the player's consent, for parents, caregivers and therapists. Shows play sessions and trends of movement range and reaction — no video, no audio, no names."),
    h("div.row", {}, input, h("button.btn", { onclick: load }, "Show report")), h("div", { style: { height: "16px" } }), out);
}

// ------------------------------------------------------------------ same game, different bodies
export function bodies(app: App) {
  const grid = h("div.bodies");
  const run = () => {
    grid.innerHTML = "";
    PERSONAS.forEach((p, pi) => {
      const pt = BODIES_TEXT.personas[pi];
      const r = simulatePersona(p);
      const c = h("canvas", { style: { width: "100%", height: "150px" }, role: "img" }) as HTMLCanvasElement;
      grid.append(h("div.panel.body-card", {}, h("h4", {}, pt ? tr(pt.name, app.s.lang) : p.name), h("p.persona", {}, pt ? tr(pt.desc, app.s.lang) : p.persona),
        h("div.mode", { style: { color: "var(--teal-2)", fontWeight: 800 } }, modeL(app, r.mapping.mode)),
        ...describeL(app, r.mapping).map((row) => h("div.map-row", {}, h("span", {}, row.role), h("b", {}, row.how))), c));
      requestAnimationFrame(() => barChart(c, [...r.scores].sort((a, b) => b.score - a.score).slice(0, 5).map((s) => ({ label: tr(SIGNAL_TEXT[s.name], app.s.lang), value: s.score, color: s.usable ? "#ffd166" : "#5a5790" }))));
    });
  };
  run();
  return h("div", { style: { display: "contents" } }, backBtn(app), h("h2.title", {}, u(app, "bodies")),
    h("p.sub", { style: { maxWidth: "760px", textAlign: "center" } }, tr(BODIES_TEXT.intro, app.s.lang)),
    grid, h("div.row", { style: { marginTop: "14px" } }, h("button.btn", { onclick: run }, "↻ " + tr(BODIES_TEXT.rerun, app.s.lang)), h("button.btn.primary", { style: { gridColumn: "auto" }, onclick: () => app.show("discovery") }, tr(BODIES_TEXT.tryIt, app.s.lang))));
}

// ------------------------------------------------------------------ about
export function about(app: App) {
  return h("div", { style: { display: "contents" } }, backBtn(app),
    h("div.panel", { style: { maxWidth: "860px", lineHeight: 1.55 } },
      h("h2.title", {}, "About PANKH"),
      h("p", {}, "PANKH (पंख, “wings”) is a 3D flight game built for Game for Good 2026 · Track 1 · AccessQuest: Gaming Without Barriers. Instead of asking players to fit a controller, a short warm-up (about 45 seconds) discovers which face movements each person controls reliably and builds their personal control scheme — an application of ability-based design (Wobbrock et al., 2011) to real-time games."),
      h("h3", {}, "Where the AI is — honestly"),
      h("ul", {},
        h("li", {}, h("b", {}, "Neural (pretrained): "), "face landmarks & blendshapes (MediaPipe Face Landmarker in the browser; the same models run through OpenVINO™ in the Edge Engine on the Intel® Core™ Ultra NPU), and Whisper speech commands via OpenVINO GenAI."),
        h("li", {}, h("b", {}, "Statistical / control: "), "Ability Discovery (Fisher-ratio controllability, repeatability, onset, independence), range-of-motion calibration, 1€ filtering, deliberate-blink timing, dynamic difficulty (target 70% success), rest suggestions, motion-aware inference scheduling. We do not call these “deep learning”.")),
      h("h3", {}, "Privacy"),
      h("p", {}, "Camera and microphone are processed on this device. No frame or audio is stored or sent anywhere. The server receives only a nickname and numeric play metrics (score, range-of-motion span, reaction time, difficulty)."),
      h("h3", {}, "Not a medical device"),
      h("p", {}, "PANKH can make movement practice more engaging and shows play metrics. It does not diagnose or treat anything."),
      h("h3", {}, "Limitations"),
      h("ul", {}, h("li", {}, "Face tracking works less well in low light — add a lamp in front of you."), h("li", {}, "Very limited facial movement (e.g. late-stage ALS) may need eye-tracking hardware — one-switch mode works with any assistive switch."), h("li", {}, "Hindi voice accuracy must be measured on your hardware before being claimed.")),
      h("h3", {}, "Credits & licences"),
      h("p.note", {}, "Three.js (MIT) · MediaPipe Tasks Vision & Face Landmarker model (Apache-2.0) · OpenVINO™, OpenVINO GenAI, NNCF (Apache-2.0) · Whisper (MIT) · PANKH source: MIT."),
    ));
}

// ------------------------------------------------------------------ voice & language panel
function voicePanel(app: App) {
  const s = app.s;
  const box = h("div.panel", {}, h("h3", {}, "Voice & language"));
  const render = () => {
    box.querySelectorAll(".dyn").forEach((e) => e.remove());
    const lang = h("select.text", { "aria-label": "Narration language" }, ...(Object.keys(LANG_LABEL) as Lang[]).map((l) => h("option", { value: l, selected: s.lang === l }, LANG_LABEL[l]))) as HTMLSelectElement;
    lang.onchange = () => { s.lang = lang.value as Lang; s.voiceName = ""; app.saveSettings(); render(); app.say(T.testVoice); };
    const cands = app.narrator.candidates(s.lang);
    const voice = h("select.text", { "aria-label": "Voice", style: { maxWidth: "230px" } },
      h("option", { value: "", selected: !s.voiceName }, cands[0] ? `Automatic (${short(cands[0].name)})` : "Automatic"),
      ...cands.map((v) => h("option", { value: v.name, selected: s.voiceName === v.name }, `${short(v.name)} · ${v.lang}${v.localService ? "" : " · online"}`))) as HTMLSelectElement;
    voice.onchange = () => { s.voiceName = voice.value; app.saveSettings(); app.say(T.testVoice); };
    const rate = h("input", { type: "range", min: 0.7, max: 1.2, step: 0.05, value: String(s.voiceRate), "aria-label": "Speaking speed" }) as HTMLInputElement;
    rate.onchange = () => { s.voiceRate = Number(rate.value); app.saveSettings(); app.say(T.testVoice); };
    box.append(
      h("div.set.dyn", {}, h("label", {}, "Narration language", h("small", {}, "Spoken guidance and its captions")), lang),
      h("div.set.dyn", {}, h("label", {}, "Voice", h("small", {}, cands.length ? `${cands.length} voice${cands.length === 1 ? "" : "s"} found for this language` : "No voice for this language on this device")), voice),
      h("div.set.dyn", {}, h("label", {}, "Speaking speed"), rate),
      h("div.set.dyn", {}, h("label", {}, "Hear a sample"), h("button.btn.small", { onclick: () => app.say(T.testVoice) }, ic("speaker", 20), "Test voice")),
      cands.length ? "" : h("p.warn-box.dyn", {}, `No ${LANG_LABEL[s.lang]} voice is installed, so captions will still appear in ${LANG_LABEL[s.lang]}. For a natural Indian voice: open PANKH in Microsoft Edge, or add one in Windows Settings → Time & language → Speech → Add voices.`),
      h("p.note.dyn", {}, "PANKH picks the most natural Indian voice available. In Microsoft Edge the natural voices are online: only the game's own sentences are sent, never your voice or camera."),
    );
  };
  render();
  speechSynthesis?.addEventListener?.("voiceschanged", () => { if (box.isConnected) render(); });
  return box;
}
const short = (n: string) => n.replace(/^Microsoft /, "").replace(/ Online \(Natural\)/, " (Natural)").replace(/ - .*$/, "");

// ------------------------------------------------------------------ sticker book
export function stickers(app: App) {
  const prog = loadProgress();
  const got = Object.keys(prog.stickers).length;
  return h("div", { style: { display: "contents" } }, backBtn(app),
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
  const grid = h("div.palettes");
  const render = () => {
    grid.innerHTML = "";
    BIRD_PALETTES.forEach((p, i) => grid.append(h("button.palette" + (app.s.birdPalette === i ? ".on" : ""), {
      onclick: () => { app.s.birdPalette = i; app.saveSettings(); app.bird.setPalette(app.world.scene, p.colors); render(); },
      "aria-label": `${p.name} colours`, "aria-pressed": String(app.s.birdPalette === i),
    }, h("span.swatches", {}, ...p.colors.map((c) => h("i", { style: { background: "#" + c.toString(16).padStart(6, "0") } }))), p.name)));
  };
  render();
  return h("div", { style: { display: "contents" } }, backBtn(app),
    h("h2.title", {}, u(app, "myBird")),
    h("p.sub", {}, u(app, "birdNote")),
    h("div.panel", { style: { width: "min(640px,100%)" } },
      h("div.set", {}, h("label", {}, u(app, "name")), name),
      grid),
  );
}
