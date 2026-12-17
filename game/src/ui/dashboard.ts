/** Home, its four sections, the sky picker and the players on this device. */
import type { App } from "../main";
import { h, toast } from "./dom";
import { ic, icon } from "./icons";
import { backBtn, card, channelL, controlsSummary, describeL, hasControls, modeL, screen, u } from "./common";
import { LEVELS } from "../core/levels";
import type { GameMode } from "../core/game";
import { LEVEL_TEXT, tr } from "../i18n";
import { dailyDone, dailyFor } from "../data/daily";
import { BIRD_PALETTES, STICKERS, isUnlocked, loadBest, loadProgress } from "./progress";
import { activePlayer, addPlayer, players as allPlayers, updatePlayer, CLEAN_NAME } from "../data/profiles";

const LOGO = `<svg viewBox="20 10 440 132" aria-hidden="true"><path d="M240 92 C200 20 110 0 30 100 C110 62 190 66 240 132 C290 66 370 62 450 100 C370 0 280 20 240 92Z" fill="#e08a1e"/><line x1="240" y1="70" x2="240" y2="140" stroke="#232069" stroke-width="5"/><circle cx="240" cy="66" r="9" fill="#fff"/></svg>`;

/** The sky "Continue" opens: the first one not finished yet, else the last one flown. */
export function continueLevel(app: App): number {
  const best = loadBest(), p = loadProgress();
  const open = LEVELS.findIndex((L) => !best[L.id] && isUnlocked(p, best, L.id, app.s.unlockAll));
  return open >= 0 ? open : Math.max(0, app.s.lastLevel);
}

export function menu(app: App) {
  const first = !hasControls(app) || (app.s.lastLevel < 0 && !app.s.mapping && app.s.channel === "keys");
  const next = LEVELS[continueLevel(app)];
  const section = (to: "play" | "mycontrols" | "progress" | "system", ico: string, title: string, sub: string) =>
    h("button.section-card", { onclick: () => app.show(to) }, h("span.section-ic", { html: icon(ico, 38) }), h("h3", {}, title), h("p", {}, sub));
  const page = screen(
    h("header.home-head", {}, h("div.mark", { html: LOGO }), h("h1", {}, "PANKH"), h("p.tagline", { lang: app.s.lang }, "The game that learns your body")),
    h("div.flight-window", { "aria-hidden": "true" }),
    first
      ? h("button.btn.primary.hero", { onclick: () => app.show("discovery") }, ic("spark", 40), h("span", {}, u(app, "discover"), h("small", {}, u(app, "discoverSub"))))
      : h("button.btn.primary.hero", { onclick: () => { app.mode = "journey"; app.startLevel(continueLevel(app), "journey"); }, "data-say": "continue|play|fly with my controls" }, ic("play", 40), h("span", {}, `${app.s.lastLevel < 0 ? "Play" : "Continue"}: ${next.name}`, h("small", {}, `with ${controlsSummary(app)}`))),
    h("div.sections", {},
      section("play", "kite", "Play", "Journey, Free Flight, Challenge and two-player co-op."),
      section("mycontrols", "sliders", "My Controls", "Find, test and adjust the way you play."),
      section("progress", "chart", "My Progress", "Reports, leaderboards and your stickers."),
      section("system", "gear", "Settings & Intel", "Accessibility, the Intel Engine and privacy.")),
    h("p.foot", {}, h("button.linkish", { onclick: () => app.show("players"), "data-say": "change player|players" }, `Playing as ${activePlayer().name} · change player`)),
  );
  page.classList.add("home");
  return page;
}

const section = (app: App, title: string, sub: string, ...items: (HTMLElement | null)[]) => screen(backBtn(app), h("h2.title", {}, title), h("p.sub", {}, sub), h("div.menu", {}, ...items));

export function play(app: App) {
  const go = (mode: GameMode) => () => { app.mode = mode; app.show("levels"); };
  const d = dailyFor(), p = loadProgress(), done = dailyDone(p);
  return section(app, "Play", "Pick how you want to fly today.",
    card("map", u(app, "journey"), "Four skies, each with a goal, a special moment and a lantern gate", go("journey")),
    card("relax", u(app, "free"), "No gate and no fail. Fly as long as you like", go("free")),
    card("trophy", u(app, "challenge"), "1 to 4 players take turns on the same sky, each with their own controls", () => app.show("match")),
    card("star", done ? "Daily challenge ✓" : "Daily challenge", `${d.level.name}: ${d.level.goal.diyas} diyas. ${done ? `Done today. ${p.daily!.streak} day${p.daily!.streak === 1 ? "" : "s"} in a row` : "A new track every day"}`, () => app.startDaily(), { say: "daily challenge|daily" }),
    card("kite", u(app, "coop"), u(app, "coopSub"), () => app.show("coop"), { say: "co op|coop|two players|kite" }),
    card("brush", u(app, "myBird"), `${app.s.birdName} · ${BIRD_PALETTES[app.s.birdPalette]?.name ?? "Saffron"}`, () => app.show("mybird")));
}

export function mycontrols(app: App) {
  const m = app.s.mapping, face = ["face", "head", "eyes"].includes(app.s.channel);
  const el = section(app, "My Controls", "Find what works for your body, then test and adjust it.",
    card("spark", u(app, "discover"), "A short warm-up that finds your best movements", () => app.show("discovery"), { cls: ".primary" }),
    card("sliders", u(app, "choose"), u(app, "chooseSub"), () => app.show("manual")),
    hasControls(app) ? card("bird", "Test my controls", "Try each one, then a practice sky", () => app.show("practice")) : null,
    face && m && m.mode !== "none" ? card("gear", "Fine-tune", "Sensitivity, dead zone and hold time", () => app.show("finetune")) : null,
    card("mic", app.s.voiceControl ? "Voice control: on" : "Voice control: off", app.s.voiceControl ? "Say any button name, or “show numbers”" : "Say button names instead of pressing them", () => { app.setVoiceControl(!app.s.voiceControl); app.show("mycontrols"); }, { cls: app.s.voiceControl ? ".on" : "", say: "voice control|voice" }));
  el.querySelector(".sub")!.after(h("div.panel.now-card", {}, h("span.note", {}, "Now playing with"), h("b", {}, channelL(app, app.s.channel)),
    face && m && m.mode !== "none" ? h("span", {}, `${modeL(app, m.mode)}: ${describeL(app, m).map((r) => `${r.role} ${r.how}`).join(" · ")}`) : null));
  return el;
}

export function progress(app: App) {
  const got = Object.keys(loadProgress().stickers).length;
  return section(app, "My Progress", "Everything here comes from your own flights.",
    card("chart", u(app, "report"), "Charts for parents, caregivers and therapists", () => app.show("report"), { say: "report|caregiver report" }),
    card("trophy", u(app, "leaderboards"), u(app, "leaderSub"), () => app.show("leaderboard"), { say: "leaderboard" }),
    card("sticker", u(app, "stickers"), u(app, "stickersOf", { n: got, m: STICKERS.length }), () => app.show("stickers"), { say: "stickers" }),
    card("people", u(app, "bodies"), u(app, "bodiesSub"), () => app.show("bodies"), { say: "different bodies|same game" }));
}

export function system(app: App) {
  return section(app, "Settings & Intel", "Make the game comfortable, and see the AI at work.",
    card("gear", u(app, "settings"), "Text size, contrast, captions, voice, speed", () => app.show("settings"), { say: "settings|accessibility" }),
    card("bolt", u(app, "engine"), app.edgeUp ? "Edge Engine connected (OpenVINO)" : "Browser AI now. Connect the Edge Engine here", () => app.engine.toggle(true), { say: "engine panel|engine" }),
    card("info", u(app, "about"), "How it works, limits, credits", () => app.show("about"), { say: "about" }));
}

// ------------------------------------------------------------------ level select
export function levels(app: App) {
  const best = loadBest(), prog = loadProgress();
  const total = Object.values(best).reduce((a, b) => a + b.stars, 0);
  const seg = h("div.seg", { role: "group", "aria-label": "Mode" }, ...([["journey", "journey"], ["free", "free"], ["challenge", "challenge"]] as const).map(([m, k]) =>
    h("button" + (app.mode === m ? ".on" : ""), { "aria-pressed": String(app.mode === m), onclick: () => { app.mode = m; app.show("levels"); } }, u(app, k))));
  return screen(backBtn(app), h("h2.title", {}, u(app, "chooseSky")),
    h("p.sub", {}, `${app.coopOn ? channelL(app, "coop") : controlsSummary(app)} · ${total} of ${LEVELS.length * 3} stars`), seg,
    h("p.note", {}, u(app, app.mode === "journey" ? "modeJourney" : app.mode === "free" ? "modeFree" : "modeChallenge")),
    h("div.grid4", {}, ...LEVELS.map((L, i) => {
      const open = app.mode !== "journey" || isUnlocked(prog, best, L.id, app.s.unlockAll), st = best[L.id]?.stars ?? 0;
      return h("button.level-card." + L.theme + (open ? "" : ".locked"), { disabled: !open, onclick: () => app.startLevel(i, app.mode), "aria-label": `${L.name}. ${L.subtitle}. ${open ? `Best ${st} stars` : `Locked. Finish ${LEVELS[i - 1].name} first`}` },
        h("div.stars", {}, "★".repeat(st) + "☆".repeat(3 - st)),
        h("h3", {}, `${L.id}. ${L.name}`), h("p", {}, tr(LEVEL_TEXT[L.id].sub, app.s.lang)),
        h("p.note", {}, open ? `Special moment: ${L.moment.title}${best[L.id] ? ` · ${u(app, "best")} ${best[L.id].score}` : ""}` : `Opens after ${LEVELS[i - 1].name}, or after three tries there`));
    })));
}

// ------------------------------------------------------------------ players on this device
export function players(app: App) {
  const me = activePlayer();
  const name = h("input.text", { maxlength: 24, placeholder: "Name (optional)", "aria-label": "Player name" }) as HTMLInputElement;
  const rename = h("input.text", { maxlength: 24, value: me.name, "aria-label": "My nickname" }) as HTMLInputElement;
  rename.onchange = () => { const v = rename.value.replace(CLEAN_NAME, "").trim(); if (v) { updatePlayer(me.id, { name: v }); app.api.ensurePlayer(); toast("Nickname saved", "good"); app.show("players"); } };
  return screen(backBtn(app), h("h2.title", {}, "Who is playing?"), h("p.sub", {}, "Each player keeps their own controls, settings, stickers and report."),
    h("div.menu", {}, ...allPlayers().map((p) => card("people", p.name, p.id === me.id ? "Playing now" : "Switch to this player", () => { app.switchPlayer(p.id); app.show("menu"); }, { cls: p.id === me.id ? ".on" : "" }))),
    h("div.panel", { style: { marginTop: "18px", width: "min(640px,100%)" } },
      h("div.set", {}, h("label", {}, "My nickname", h("small", {}, "Shown on leaderboards. Please don't use your full name")), rename),
      h("div.set", {}, name, h("button.btn.small", { onclick: () => { app.switchPlayer(addPlayer(name.value).id); app.show("menu"); } }, "Add player"))));
}
