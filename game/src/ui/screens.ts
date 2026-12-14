/** All non-gameplay screens. Each returns an element; every control is a big, labelled, scannable button. */
import type { App } from "../main";
import { h, toast, fmt } from "./dom";
import { barChart, lineChart } from "./charts";
import { CHANNEL_LABEL, type Channel, type Settings } from "./settings";
import { LEVELS } from "../core/levels";
import {
  AbilityDiscovery, PROMPTS, MODE_LABEL, describeMapping, assignControls, type ControlMapping, type DiscoveryResult, type PhaseInfo, type Prompt,
} from "../adapt/abilityDiscovery";
import { SIGNALS, SIGNAL_META, type SignalName } from "../adapt/signals";
import { percentile } from "../adapt/calibration";
import type { SourceFrame } from "../input/providers/signalSource";
import type { GameMode } from "../core/game";
import { PERSONAS, simulatePersona } from "../adapt/personas";

const LOGO = `<svg viewBox="0 0 480 150" aria-hidden="true"><path d="M240 92 C200 20 110 0 30 100 C110 62 190 66 240 132 C290 66 370 62 450 100 C370 0 280 20 240 92Z" fill="#e08a1e"/><line x1="240" y1="70" x2="240" y2="140" stroke="#232069" stroke-width="5"/><circle cx="240" cy="66" r="9" fill="#fff"/></svg>`;

const backBtn = (app: App, to: Parameters<App["show"]>[0] = "menu") => h("button.btn.small.back", { onclick: () => app.show(to), "aria-label": "Back" }, "← Back");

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
  return h("div", { style: { display: "contents" } },
    h("div.logo", { html: LOGO }),
    h("div.logo", {}, h("h1", {}, "PANKH")),
    h("p.tagline", {}, "The game that learns your body. Sit back — PANKH discovers what you can move and builds the controls around you."),
    h("div.menu", { role: "menu" },
      h("button.btn.primary", { onclick: () => app.show("discovery") }, h("span.ic", {}, "✨"), h("span", {}, "Discover my controls", h("small", {}, "30-second warm-up flight · camera stays on this device"))),
      hasMap ? h("button.btn", { onclick: () => { app.s.channel = "face"; app.saveSettings(); app.show("controls", null); } }, h("span.ic", {}, "🪪"), h("span", {}, "Fly with my controls", h("small", {}, describeMapping(m!).map((r) => r.how).join(" · ")))) : null,
      h("button.btn", { onclick: () => app.show("manual") }, h("span.ic", {}, "🎛"), h("span", {}, "Choose how to play", h("small", {}, "Head · eyes · voice · one switch · keys · audio-first"))),
      h("button.btn", { onclick: () => app.show("coop") }, h("span.ic", {}, "🪁"), h("span", {}, "Kite & Charkhi co-op", h("small", {}, "One steers, one holds the string — win together"))),
      h("button.btn", { onclick: () => { app.mode = "journey"; app.show("levels"); } }, h("span.ic", {}, "🗺"), h("span", {}, "Journey", h("small", {}, `Playing with: ${CHANNEL_LABEL[app.s.channel]}`))),
      h("button.btn", { onclick: () => app.show("bodies") }, h("span.ic", {}, "👥"), h("span", {}, "Same game, different bodies", h("small", {}, "See Ability Discovery adapt to 3 players"))),
      h("button.btn", { onclick: () => app.show("leaderboard") }, h("span.ic", {}, "🏆"), h("span", {}, "Leaderboards", h("small", {}, "Fair: ranked per control channel"))),
      h("button.btn", { onclick: () => app.show("settings") }, h("span.ic", {}, "⚙"), h("span", {}, "Settings & accessibility")),
      h("button.btn", { onclick: () => app.engine.toggle(true) }, h("span.ic", {}, "⚡"), h("span", {}, "Intel Engine panel", h("small", {}, app.edgeUp ? "Edge Engine connected (OpenVINO)" : "Browser AI · connect the Edge Engine"))),
      h("button.btn", { onclick: () => app.show("report") }, h("span.ic", {}, "📈"), h("span", {}, "Carer progress report")),
      h("button.btn", { onclick: () => app.show("about") }, h("span.ic", {}, "ℹ"), h("span", {}, "About PANKH & privacy")),
    ),
    h("p.foot", {}, "Keyboard: Tab / Enter · One switch: turn on menu scanning in Settings · ", h("span.kbd", {}, "E"), " engine panel · ", h("span.kbd", {}, "Shift+C"), " captions"),
  );
}

// ------------------------------------------------------------------ Ability Discovery
export function discovery(app: App) {
  const wrap = h("div", { style: { display: "contents" } });
  const status = h("p.sub", {}, "Starting your camera… (nothing leaves this device)");
  wrap.append(backBtn(app), h("h2.title", {}, "Ability Discovery"), status);
  start();
  return wrap;

  async function start() {
    try { await app.ensureSource(); }
    catch {
      status.textContent = "";
      wrap.append(h("div.panel", { style: { maxWidth: "620px", textAlign: "center" } },
        h("h3", {}, "I couldn't open the camera"),
        h("p", {}, "That's okay — you can still play. Allow camera access in the browser bar and try again, or choose another way to play (one switch, keyboard, voice, audio-first)."),
        h("div.row", {}, h("button.btn", { onclick: () => app.show("discovery") }, "Try again"), h("button.btn", { onclick: () => app.show("manual") }, "Other ways to play")),
      ));
      return;
    }
    run();
  }

  function run() {
    status.textContent = "Sit comfortably, hands in your lap. Follow the bird's prompts — try each move; if you can't, just stay relaxed. That's fine!";
    const disc = new AbilityDiscovery();
    const icon = h("div.prompt-icon", { "aria-hidden": "true" }, "🪁");
    const text = h("div.prompt-text", { role: "status", "aria-live": "assertive" }, "Get ready…");
    const phase = h("span.phase.rest", {}, "READY");
    const prog = h("i");
    const count = h("p.note", {}, "");
    const cam = h("div.cam-wrap");
    const overlay = h("canvas", { width: 320, height: 240 }) as HTMLCanvasElement;
    if (app.source?.video) cam.append(app.source.video);
    else cam.append(h("div", { style: { display: "grid", placeItems: "center", height: "100%", color: "#5ce1e6", fontWeight: 800 } }, "⚡ Edge Engine camera (OpenVINO)"));
    cam.append(overlay);
    const bars = h("div.sig-bars", { role: "img", "aria-label": "Live face signal strengths" });
    const rows = new Map<SignalName, { el: HTMLElement; bar: HTMLElement; val: HTMLElement }>();
    for (const s of SIGNALS) {
      const bar = h("i"), val = h("span.val", {}, "0");
      const el = h("div.sig", {}, h("span", {}, SIGNAL_META[s].label), h("div.bar", {}, bar), val);
      rows.set(s, { el, bar, val }); bars.append(el);
    }
    wrap.append(h("div.disc", {},
      h("div", {}, h("div.panel.prompt-card", {}, icon, text, phase, h("div.progress", {}, prog), count), h("div", { style: { height: "14px" } }), cam),
      h("div.panel", {}, h("h3", { style: { marginTop: 0 } }, "What PANKH sees — 14 face signals"), h("p.note", {}, "Bars show movement away from your resting face. Highlighted = what this prompt asks for."), bars),
    ));

    // Rest statistics for live bars (running mean of 'rest' phases).
    const restSum: Record<string, number> = {}, restN: Record<string, number> = {}, span: Record<string, number> = {};
    let started = false, lastKey = "", startAt = performance.now() + 3200;
    app.narrator.say("Let's discover how you like to fly. Sit back and relax. Follow my prompts — and if a move is hard, just rest. That's okay.");

    app.liveSignalsCb = (f: SourceFrame) => {
      const now = performance.now();
      // Landmark overlay
      const ctx = overlay.getContext("2d")!;
      ctx.clearRect(0, 0, overlay.width, overlay.height);
      if (f.landmarks) { ctx.fillStyle = "#5ce1e6"; for (let i = 0; i < f.landmarks.length; i += 2) { ctx.beginPath(); ctx.arc(f.landmarks[i] * 320, f.landmarks[i + 1] * 240, 2.4, 0, 7); ctx.fill(); } }
      if (!f.face) { text.textContent = "I can't see your face — move into the camera view"; return; }
      if (!started) {
        const left = Math.ceil((startAt - now) / 1000);
        text.textContent = left > 0 ? `Starting in ${left}…` : "Go!";
        if (now >= startAt) { started = true; disc.start(now); }
      }
      if (started) {
        const ph = disc.phase(now);
        disc.push(f.signals, now);
        if (ph.done) { finish(); return; }
        const p = PROMPTS[ph.prompt];
        const key = `${ph.prompt}-${ph.rep}-${ph.kind}`;
        if (key !== lastKey) { lastKey = key; onPhase(ph, p); }
        prog.style.width = `${ph.totalProgress * 100}%`;
        count.textContent = `Move ${ph.prompt + 1} of ${PROMPTS.length}`;
        rows.forEach((r, s) => r.el.classList.toggle("expected", p.expects.includes(s)));
        if (ph.kind === "rest" && ph.elapsedInPhase > 200) for (const s of SIGNALS) { restSum[s] = (restSum[s] ?? 0) + (f.signals[s] ?? 0); restN[s] = (restN[s] ?? 0) + 1; }
      }
      for (const s of SIGNALS) {
        const v = f.signals[s] ?? 0, mu = restN[s] ? restSum[s] / restN[s] : v;
        const d = v - mu;
        span[s] = Math.max(span[s] ?? (s.startsWith("head") ? 15 : 0.5), Math.abs(d));
        const n = Math.max(-1, Math.min(1, d / span[s]));
        const r = rows.get(s)!;
        r.bar.style.left = n < 0 ? `${50 + n * 50}%` : "50%";
        r.bar.style.width = `${Math.abs(n) * 50}%`;
        r.val.textContent = s.startsWith("head") ? `${v.toFixed(0)}°` : v.toFixed(2);
      }
    };

    function onPhase(ph: PhaseInfo, p: Prompt) {
      if (ph.kind === "rest") {
        phase.className = "phase rest"; phase.textContent = "RELAX";
        icon.textContent = "😌"; text.textContent = ph.rep === 0 ? `Next: ${p.move[0].toLowerCase()}` : "Relax…";
      } else {
        phase.className = "phase move"; phase.textContent = "MOVE";
        icon.textContent = p.icon; text.textContent = p.move[ph.rep];
        app.narrator.say(p.move[ph.rep].replace("…", "").replace("(hold)", ""));
        app.audio.discoveryBeep(true);
      }
    }

    function finish() {
      app.liveSignalsCb = null;
      const res = disc.analyse();
      app.audio.gate();
      app.setMapping(res.mapping);
      app.s.channel = res.mapping.mode === "none" ? "keys" : "face";
      app.saveSettings();
      app.show("controls", res);
    }
  }
}

// ------------------------------------------------------------------ Your Controls card
export function controls(app: App, res: DiscoveryResult | null) {
  const m = app.s.mapping;
  const wrap = h("div", { style: { display: "contents" } });
  wrap.append(backBtn(app));
  if (!m || m.mode === "none") {
    wrap.append(h("div.panel.controls-card", {},
      h("h2.title", {}, "Let's find another way"),
      h("p", {}, "I couldn't find a face movement that was reliable enough this time (lighting and camera angle matter a lot). You can try again, or play with one switch, the keyboard, voice or audio-first — the game is designed for all of them."),
      h("div.menu", { style: { gridTemplateColumns: "1fr 1fr" } }, h("button.btn", { onclick: () => app.show("discovery") }, "↻ Try again"), h("button.btn", { onclick: () => app.show("manual") }, "🎛 Other ways to play")),
    ));
    return wrap;
  }
  const card = h("div.panel.controls-card", {},
    h("h2.title", {}, "Your Controls"),
    h("div.mode", {}, MODE_LABEL[m.mode]),
    ...describeMapping(m).map((r, i) => h("div.map-row", { style: { animationDelay: `${i * 0.15}s` } }, h("span", {}, r.role), h("b", {}, r.how))),
    h("p.note", {}, m.mode === "full3d" ? "Three independent signals found → full 3D flight." : m.mode === "lanes2d" ? "Two signals → steer between lanes; height is automatic." : "One reliable signal → lanes light up in turn; use it to choose."),
    h("div.menu", { style: { gridTemplateColumns: "1fr" } },
      h("button.btn.primary", { onclick: () => { app.s.channel = "face"; app.saveSettings(); app.mode = "journey"; app.show("levels"); } }, h("span.ic", {}, "🕊"), "Fly!"),
    ),
    h("div.row", { style: { marginTop: "10px" } },
      h("button.btn.small", { onclick: () => app.show("discovery") }, "↻ Redo warm-up"),
      h("button.btn.small", { onclick: () => override(app, m, res, card) }, "✎ Adjust controls"),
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
  const pick = async (ch: Channel) => {
    app.s.channel = ch;
    if (ch === "audio") { app.s.audioFirst = true; app.s.beacons = true; app.s.narration = true; }
    else if (app.s.audioFirst && ch !== "keys") app.s.audioFirst = false;
    app.saveSettings();
    if (ch === "head" || ch === "eyes") { app.show("calib", ch); return; }
    if (ch === "voice") {
      const edgeVoice = app.edgeUp && (await app.edge.refreshStatus()).voice;
      if (!edgeVoice) toast(app.s.browserVoice ? "Using browser speech recognition (may be online)" : "Voice needs the Edge Engine (Whisper, offline) — or enable browser voice in Settings", "warn", 6000);
    }
    if (ch === "switch") { app.s.scanMenus = true; app.saveSettings(); }
    app.mode = "journey"; app.show("levels");
  };
  const opt = (ch: Channel, ic: string, title: string, sub: string) => h("button.btn", { onclick: () => pick(ch) }, h("span.ic", {}, ic), h("span", {}, title, h("small", {}, sub)));
  return h("div", { style: { display: "contents" } }, backBtn(app),
    h("h2.title", {}, "Choose how to play"),
    h("p.sub", {}, "Every action works through every channel. You can change any time."),
    h("div.menu", {},
      opt("head", "🙂", "Head + long blink", "Steer with small head turns; boost with a long blink (≤15 s calibration)"),
      opt("eyes", "👁", "Eyes only", "Lanes light up in turn; a long blink chooses"),
      opt("voice", "🎤", "Voice", "“left”, “right”, “boost”, “pause” · Hindi: “baayen”, “daayen”, “udo”"),
      opt("switch", "🔘", "One switch", "Any single key, mouse button or touch · hold to pause"),
      opt("keys", "⌨", "Keyboard / gamepad", "Arrows or WASD + Space · stick + A"),
      opt("audio", "🔊", "Audio-first", "3D sound beacons + narration — playable with eyes closed"),
    ),
  );
}

// ------------------------------------------------------------------ guided calibration (head / eyes)
export function calib(app: App, ch: "head" | "eyes") {
  const wrap = h("div", { style: { display: "contents" } });
  const text = h("div.prompt-text", { role: "status", "aria-live": "assertive" }, "Starting camera…");
  const prog = h("i");
  wrap.append(backBtn(app, "manual"), h("h2.title", {}, ch === "head" ? "Quick head calibration" : "Eyes-only setup"),
    h("div.panel.prompt-card", { style: { width: "min(560px,100%)" } }, text, h("div.progress", {}, prog)));
  const steps = ch === "head"
    ? [["centre", "Look at the middle of the screen"], ["left", "Turn your head LEFT, comfortably"], ["right", "Now turn RIGHT"], ["up", "Look UP"], ["down", "Look DOWN"], ["blink", "Close your eyes for a moment…"]]
    : [["centre", "Look at the screen and relax your eyes"], ["blink", "Close your eyes for a moment…"]];
  const STEP_MS = 2000;
  const data: Record<string, { yaw: number[]; pitch: number[]; blink: number[] }> = {};
  app.ensureSource().then(() => {
    const t0 = performance.now() + 1500;
    let lastIdx = -1;
    app.narrator.say("Quick calibration. Follow the prompts.");
    app.liveSignalsCb = (f) => {
      const now = performance.now();
      if (now < t0) { text.textContent = "Get comfortable…"; return; }
      const idx = Math.floor((now - t0) / STEP_MS);
      if (idx >= steps.length) { app.liveSignalsCb = null; done(); return; }
      if (idx !== lastIdx) { lastIdx = idx; text.textContent = steps[idx][1]; app.narrator.say(steps[idx][1]); app.audio.discoveryBeep(true); }
      prog.style.width = `${((now - t0) / (STEP_MS * steps.length)) * 100}%`;
      if (!f.face || now - t0 - idx * STEP_MS < 500) return; // skip reaction time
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
    toast("Calibrated to your range of motion", "good");
    app.mode = "journey"; app.show("levels");
  }
}

// ------------------------------------------------------------------ level select
export function levels(app: App) {
  const best = loadBest();
  const modeSeg = h("div.seg", { role: "group", "aria-label": "Mode" });
  const modes: [GameMode, string][] = [["journey", "Journey"], ["free", "Free Flight"], ["challenge", "Challenge"]];
  const renderSeg = () => { modeSeg.innerHTML = ""; modes.forEach(([m, l]) => modeSeg.append(h("button" + (app.mode === m ? ".on" : ""), { onclick: () => { app.mode = m; renderSeg(); } }, l))); };
  renderSeg();
  return h("div", { style: { display: "contents" } }, backBtn(app),
    h("h2.title", {}, "Choose a sky"),
    h("p.sub", {}, `Controls: ${CHANNEL_LABEL[app.s.channel]} · `, h("a", { href: "#", style: { color: "var(--teal-2)" }, onclick: (e: Event) => { e.preventDefault(); app.show("manual"); } }, "change")),
    modeSeg,
    h("p.note", {}, app.mode === "journey" ? "Journey: difficulty adapts to keep you at ~70% success." : app.mode === "free" ? "Free Flight: relaxed, no fail — great for gentle movement practice." : "Challenge: fixed difficulty, ranked against players using the same channel."),
    h("div.grid3", { style: { marginTop: "12px" } }, ...LEVELS.map((L, i) =>
      h("button.level-card." + L.theme, { onclick: () => app.startLevel(i, app.mode), "aria-label": `${L.name}. ${L.subtitle}. Best ${best[L.id]?.stars ?? 0} stars` },
        h("div.stars", {}, "★".repeat(best[L.id]?.stars ?? 0) + "☆".repeat(3 - (best[L.id]?.stars ?? 0))),
        h("h3", {}, `${L.id}. ${L.name}`), h("p", {}, L.subtitle),
        best[L.id] ? h("p.note", { style: { color: "#fff" } }, `Best score ${best[L.id].score}`) : null))),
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
    h("h2.title", {}, "🪁 Kite & Charkhi"),
    h("p.sub", { style: { maxWidth: "720px", textAlign: "center" } }, "Inspired by Makar Sankranti: one player flies the kite (steering), the other holds the charkhi — the string spool — controlling height and boost. Each uses whatever channel suits them. You win together, as equals."),
    h("div.grid2", {},
      h("div.panel", {}, h("h3", {}, "Player 1 · the kite (steer left/right)"),
        h("p", {}, hasFace ? `Face — ${describeMapping(app.s.mapping!)[0]?.how ?? "your discovered controls"}` : "Keys A / D"),
        h("div.row", { style: { justifyContent: "flex-start" } },
          h("button.btn.small", { onclick: () => app.show("discovery") }, hasFace ? "↻ Rediscover face controls" : "✨ Discover face controls"))),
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
    h("h2.title", {}, done ? `${g.level.name} complete!` : "Out of feathers"),
    h("div.big-stars", { "aria-label": `${stars} of 3 stars` }, ...starEls),
    h("div.stats-grid", {},
      cell(String(s.score), "score"), cell(`${s.diyas}/${s.diyasTotal}`, "diyas"), cell(`${s.freed}/${s.cagesTotal}`, "birds freed"),
      cell(`${s.rings}/${s.ringsTotal}`, "wind rings"), cell(String(s.maxCombo), "best combo"), cell(`${(s.timeMs / 1000).toFixed(0)} s`, "flight time"),
      cell(Number.isFinite(rt) ? `${rt.toFixed(0)} ms` : "–", "reaction (approx.)"), cell(lat ? `${lat.latP50.toFixed(0)} ms` : "–", "AI latency p50"),
    ),
    h("h3", {}, "How the game adapted to you"),
    h("p.note", {}, "Difficulty (saffron) and your success rate (teal). The dashed line is the 70% success target."),
    ddaC,
    lb,
    h("div.menu", { style: { marginTop: "12px" } },
      done && app.levelIdx < LEVELS.length - 1 ? h("button.btn.primary", { onclick: () => app.startLevel(app.levelIdx + 1, app.mode) }, "Next sky →") : null,
      h("button.btn", { onclick: () => app.startLevel(app.levelIdx, app.mode) }, h("span.ic", {}, "↻"), done ? "Fly again" : "Try again"),
      h("button.btn", { onclick: () => app.quitToMenu() }, h("span.ic", {}, "⌂"), "Menu"),
    ),
  );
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
      h("div.panel", {}, h("h3", {}, "Seeing"),
        toggle("contrast", "High contrast", "Bold outlines on obstacles, stronger colours"),
        toggle("colorSafe", "Colour-blind-safe palette"),
        range("textScale", "Text size", 0.9, 1.6, 0.1, "×"),
        toggle("reducedMotion", "Reduced motion", "No screen shake or UI animation"),
        toggle("photosafe", "No flashing (photosensitivity-safe)", "Lightning becomes a slow dim pulse"),
        toggle("glow", "Glow effects", "Turn off on slower laptops"),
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
        range("scanMs", "Scan speed", 600, 3000, 100, " ms", "Time each lane / menu item stays lit"),
        toggle("scanMenus", "Menu scanning", "Menus step automatically; any action selects"),
        toggle("restSuggestions", "Rest suggestions (experimental)", "Slows the game and suggests a rest when your control signal weakens. Not a medical measure.")),
      h("div.panel", {}, h("h3", {}, "AI engine & privacy"),
        toggle("preferEdge", "Prefer the Edge Engine", "Use OpenVINO on this Intel PC when it's running"),
        h("div.set", {}, h("label", {}, "Edge Engine address"), engUrl),
        toggle("browserVoice", "Browser voice recognition", "Off by default: some browsers send audio online. The Edge Engine's Whisper runs offline."),
        h("div.set", {}, h("label", {}, "Your nickname", h("small", {}, app.api.player ? `Share code for carers: ${app.api.player.share_code}` : "Offline — no profile yet")), h("span.chip", {}, app.api.player?.handle ?? "–")),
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

// ------------------------------------------------------------------ carer report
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
  return h("div", { style: { display: "contents" } }, backBtn(app), h("h2.title", {}, "Carer progress report"),
    h("p.sub", { style: { maxWidth: "700px", textAlign: "center" } }, "Shared by code, with the player's consent. Shows play sessions and trends of movement range and reaction — no video, no audio, no names."),
    h("div.row", {}, input, h("button.btn", { onclick: load }, "Show report")), h("div", { style: { height: "16px" } }), out);
}

// ------------------------------------------------------------------ same game, different bodies
export function bodies(app: App) {
  const grid = h("div.bodies");
  const run = () => {
    grid.innerHTML = "";
    PERSONAS.forEach((p) => {
      const r = simulatePersona(p);
      const c = h("canvas", { style: { width: "100%", height: "150px" }, role: "img" }) as HTMLCanvasElement;
      grid.append(h("div.panel.body-card", {}, h("h4", {}, p.name), h("p.persona", {}, p.persona),
        h("div.mode", { style: { color: "var(--teal-2)", fontWeight: 800 } }, MODE_LABEL[r.mapping.mode]),
        ...describeMapping(r.mapping).map((row) => h("div.map-row", {}, h("span", {}, row.role), h("b", {}, row.how))), c));
      requestAnimationFrame(() => barChart(c, [...r.scores].sort((a, b) => b.score - a.score).slice(0, 5).map((s) => ({ label: SIGNAL_META[s.name].label, value: s.score, color: s.usable ? "#ffd166" : "#5a5790" }))));
    });
  };
  run();
  return h("div", { style: { display: "contents" } }, backBtn(app), h("h2.title", {}, "Same game, different bodies"),
    h("p.sub", { style: { maxWidth: "760px", textAlign: "center" } }, "These are simulated warm-up recordings (with sensor noise) run through the real Ability Discovery algorithm — the same code that runs on your camera. Each body gets a different, complete control scheme."),
    grid, h("div.row", { style: { marginTop: "14px" } }, h("button.btn", { onclick: run }, "↻ Re-run with new noise"), h("button.btn.primary", { style: { gridColumn: "auto" }, onclick: () => app.show("discovery") }, "Try it with your body")));
}

// ------------------------------------------------------------------ about
export function about(app: App) {
  return h("div", { style: { display: "contents" } }, backBtn(app),
    h("div.panel", { style: { maxWidth: "860px", lineHeight: 1.55 } },
      h("h2.title", {}, "About PANKH"),
      h("p", {}, "PANKH (पंख, “wings”) is a 3D flight game built for Game for Good 2026 · Track 1 · AccessQuest: Gaming Without Barriers. Instead of asking players to fit a controller, a 30-second warm-up discovers which face movements each person controls reliably and builds their personal control scheme — an application of ability-based design (Wobbrock et al., 2011) to real-time games."),
      h("h3", {}, "Where the AI is — honestly"),
      h("ul", {},
        h("li", {}, h("b", {}, "Neural (pretrained): "), "face landmarks & blendshapes (MediaPipe Face Landmarker in the browser; the same models run through OpenVINO™ in the Edge Engine on the Intel® Core™ Ultra NPU), and Whisper speech commands via OpenVINO GenAI."),
        h("li", {}, h("b", {}, "Statistical / control: "), "Ability Discovery (Fisher-ratio controllability, repeatability, onset, independence), range-of-motion calibration, 1€ filtering, deliberate-blink timing, dynamic difficulty (target 70% success), rest suggestions, motion-aware inference scheduling. We do not call these “deep learning”.")),
      h("h3", {}, "Privacy"),
      h("p", {}, "Camera and microphone are processed on this device. No frame or audio is stored or sent anywhere. The server receives only a nickname and numeric play metrics (score, range-of-motion span, reaction time, difficulty)."),
      h("h3", {}, "Not a medical device"),
      h("p", {}, "PANKH can make movement practice more engaging and shows play metrics. It does not diagnose or treat anything."),
      h("h3", {}, "Limitations"),
      h("ul", {}, h("li", {}, "Webcam perception degrades in low light; bring a lamp."), h("li", {}, "Very limited facial movement (e.g. late-stage ALS) may need eye-tracking hardware — one-switch mode works with any assistive switch."), h("li", {}, "Hindi voice accuracy must be measured on your hardware before being claimed.")),
      h("h3", {}, "Credits & licences"),
      h("p.note", {}, "Three.js (MIT) · MediaPipe Tasks Vision & Face Landmarker model (Apache-2.0) · OpenVINO™, OpenVINO GenAI, NNCF (Apache-2.0) · Whisper (MIT) · PANKH source: MIT."),
    ));
}
