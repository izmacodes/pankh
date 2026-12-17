/** Screens that show a player's own results: results, report, leaderboards, different bodies. */
import type { App } from "../main";
import { h, toast } from "./dom";
import { barChart, lineChart } from "./charts";
import { CHANNEL_LABEL, type Channel } from "./settings";
import { LEVELS } from "../core/levels";
import { PERSONAS, simulatePersona } from "../adapt/personas";
import { icon, ic } from "./icons";
import { backBtn, card, channelL, choice, describeL, modeL, screen, u } from "./common";
import { BODIES_TEXT, LEVEL_TEXT, SIGNAL_TEXT, tr } from "../i18n";
import { deviceBoard, mergeReport, periodStart, rankRows, type BoardEntry, type ReportRow } from "../data/history";
import { activePlayer } from "../data/profiles";
import { loadProgress } from "./progress";
import { bodyCards, removeCard, type DiscoveryRecord } from "../data/discoveries";
import { NOTE, download, toCsv, toPdf } from "../data/exportReport";

const sky = (l: number) => LEVELS[l - 1]?.name ?? String(l);
const chart = (hgt = 160) => h("canvas", { style: { width: "100%", height: `${hgt}px` }, role: "img" }) as HTMLCanvasElement;
const metric = (v: string, l: string) => h("div.metric", {}, h("b", {}, v), h("span", {}, l));

// ------------------------------------------------------------------ results
export function results(app: App) {
  const g = app.game, f = app.lastFlight;
  if (!g) return screen(h("button.btn", { onclick: () => app.show("menu") }, u(app, "menu")));
  const done = g.state === "complete", free = g.endless, stars = g.stars(), s = g.stats, L = app.s.lang;
  const name = tr(LEVEL_TEXT[g.level.id].name, L);
  const label = { diyas: "diyas lit", birds: "birds freed", rings: "wind rings", gate: "lantern gate" };
  const ddaC = chart(120);
  const ch = app.dbChannel(), lbHead = () => h("h3", {}, `${name} · ${CHANNEL_LABEL[ch as Channel]}`);
  const lb = h("div.board-box", {}, lbHead(), boardTable(boardNow(app, g.level.id, ch, "all")));          // at once, from this device
  const [n1, n2] = app.s.coopNames, c = s.coop;
  const panel = h("div.panel.results", {},
    h("h2.title", {}, free ? "Free Flight summary" : done ? u(app, "complete", { sky: name }) : u(app, "outOfFeathers")),
    app.newBest ? h("p.your-rank", {}, "★ New personal best") : null,
    app.daily && done ? h("p.your-rank", {}, `Daily challenge done · ${loadProgress().daily?.streak ?? 1} in a row`) : null,
    free ? h("p.sub", {}, `${Math.round(g.distance)} m over ${name}`) : h("div.big-stars", { "aria-label": `${stars} of 3 stars` }, ...[0, 1, 2].map((i) => h("span" + (i < stars ? ".on" : ""), { style: { animationDelay: `${0.2 + i * 0.25}s` } }, "★"))),
    free ? null : h("div.goals-done", {}, ...g.objectives().map((o) => h("span" + (o.done ? ".on" : ""), {}, `${o.done ? "★" : "☆"} ${o.id === "gate" ? label.gate : `${o.have}/${o.need} ${label[o.id]}`}`))),
    done && !free ? h("div.postcard." + g.level.theme, { lang: L }, h("div.postcard-stamp", { html: icon(g.level.theme === "sankranti" ? "kite" : g.level.theme === "monsoon" ? "bolt" : g.level.theme === "festival" ? "diya" : "bird", 40) }),
      h("div", {}, h("b", {}, u(app, "postcardFrom", { sky: name })), h("p", {}, tr(LEVEL_TEXT[g.level.id].postcard, L)))) : null,
    g.opt.coop ? h("div.grid2.coop-results", {},
      h("div.metric.p1", {}, h("b", {}, n1), h("span", {}, `${c.p1.dodges} dodges · ${c.p1.items} collected`)),
      h("div.metric.p2", {}, h("b", {}, n2), h("span", {}, `${c.p2.boosts} boosts · ${c.p2.items} collected · ${c.p2.dodges} dodges`))) : null,
    h("div.menu", {},
      done && !free && app.levelIdx < LEVELS.length - 1 ? h("button.btn.primary", { onclick: () => app.startLevel(app.levelIdx + 1, app.mode), "data-say": "next sky" }, u(app, "next")) : null,
      h("button.btn", { onclick: () => app.startLevel(app.levelIdx, app.mode), "data-say": "play again" }, ic("restart"), g.opt.coop ? "Play again" : done ? u(app, "again") : u(app, "tryAgain")),
      g.opt.coop ? h("button.btn", { onclick: () => app.swapCoop() }, ic("people"), "Swap roles") : null,
      h("button.btn", { onclick: () => app.show("report"), "data-say": "report|full report" }, ic("chart"), "Open full report"),
      h("button.btn", { onclick: () => app.quitToMenu() }, ic("home"), u(app, "menu"))),
    h("h3", {}, "Session summary"),
    h("div.stats-grid", {}, metric(String(s.score), u(app, "score")), metric(`${(s.timeMs / 1000).toFixed(0)} s`, u(app, "time")), metric(String(s.diyas), u(app, "diyas")), metric(String(s.freed), u(app, "birdsFreed")), metric(String(s.maxCombo), u(app, "combo")), metric(String(s.closeCalls), "close calls"), metric(String(s.powers), "power-ups"),
      metric(f?.reactionMs ? `${f.reactionMs.toFixed(0)} ms` : "–", "reaction (approx.)"), metric(f?.romYaw ? f.romYaw.toFixed(f.romYaw > 2 ? 0 : 2) : "–", "range of motion"), metric(f?.latencyMs ? `${f.latencyMs.toFixed(0)} ms` : "–", "AI latency, typical")),
    h("p.note", { "data-sync": "" }, f?.synced ? "Synced" : "Saved on this device"),
    h("h3", {}, u(app, "adapted")), h("p.note", {}, "Difficulty (saffron) and your success rate (teal). The dashed line is the 70% target."), ddaC,
    free ? null : lb);
  if (done && !free) setTimeout(() => { if (app.screen === "results" && app.game === g) app.say(LEVEL_TEXT[g.level.id].postcard, false); }, 1500);
  requestAnimationFrame(() => lineChart(ddaC, [{ label: "difficulty", color: "#e08a1e", values: g.dda.history.map((x) => x.d) }, { label: "success rate", color: "#5ce1e6", values: g.dda.history.map((x) => x.r) }], { min: 0, max: 1, target: 0.7, xLabel: "time" }));
  if (!free) (async () => { await app.api.sync(); const b = await loadBoard(app, g.level.id, ch, "all"); lb.replaceChildren(lbHead(), boardTable(b)); const n = panel.querySelector("[data-sync]"); if (n && app.api.history.list().find((x) => x.id === f?.id)?.synced) n.textContent = "Synced"; })();
  return screen(panel);
}

// ------------------------------------------------------------------ leaderboards
interface BoardData { rows: BoardEntry[]; you: BoardEntry | null; offline: boolean; checking?: boolean; }
/** What this device knows right now, without waiting for anything. */
function boardNow(app: App, level: number, channel: string, period: "today" | "week" | "all"): BoardData {
  const rows = deviceBoard(app.api.history.list(), level, channel, periodStart(period), activePlayer().id);
  return { rows: rows.slice(0, 10), you: rows.find((x) => x.me) ?? null, offline: false, checking: true };
}
/** Server ranking plus anything on this device that has not synced yet; offline, this device only. */
export async function loadBoard(app: App, level: number, channel: string, period: "today" | "week" | "all"): Promise<BoardData> {
  const me = activePlayer().id, since = periodStart(period);
  await app.api.history.ready;
  const all = app.api.history.list(), r = await app.api.board(level, channel, period);
  if (!r) { const rows = deviceBoard(all, level, channel, since, me); return { rows: rows.slice(0, 10), you: rows.find((x) => x.me) ?? null, offline: true }; }
  const waiting = deviceBoard(all, level, channel, since, me, true).filter((p) => { const on = p.me ? r.you : r.rows.find((x) => x.handle === p.handle); return !on || on.score < p.score; });
  if (!waiting.length) return { rows: r.rows, you: r.you, offline: false };
  const rows = rankRows([...r.rows.filter((x) => !(x.me && waiting.some((w) => w.me)) && !waiting.some((w) => !w.me && w.handle === x.handle)), ...waiting]);
  return { rows: rows.slice(0, 10), you: rows.find((x) => x.me) ?? r.you, offline: false };
}
function boardTable(b: BoardData): HTMLElement {
  if (!b.rows.length) return h("p.note", {}, b.checking ? "Checking for other players…" : b.offline ? "You're offline and there are no flights here yet. Finish this sky to start the board." : "No scores here yet. Finish this sky to take the first place!");
  const row = (r: BoardEntry) => h("tr" + (r.me ? ".me" : ""), {}, h("td", {}, String(r.rank)), h("td", {}, r.handle, r.me ? h("b.you", {}, " you") : null, r.pending ? h("span.chip.warn", {}, "Not synced yet") : null), h("td", {}, String(r.score)), h("td", {}, "★".repeat(r.stars)));
  return h("div", {}, b.offline ? h("p.note", {}, "Offline: players on this device only.") : b.checking ? h("p.note", {}, "Players on this device. Checking for others…") : null,
    h("table.t.board", {}, h("tr", {}, ...["#", "Flyer", "Score", "Stars"].map((x) => h("th", {}, x))), ...b.rows.map(row), b.you && !b.rows.some((r) => r.me) ? row(b.you) : null),
    b.you ? h("p.your-rank", {}, `You: #${b.you.rank}`) : h("p.note", {}, "You have no finished flight on this board yet."));
}

export function leaderboard(app: App) {
  let level = Math.max(1, app.s.lastLevel + 1), channel: Channel = app.s.channel, period: "today" | "week" | "all" = "all", run = 0;
  const box = h("div.panel.board-box", { "aria-live": "polite" });
  const load = async () => { const id = ++run; box.replaceChildren(boardTable(boardNow(app, level, channel, period))); const b = await loadBoard(app, level, channel, period); if (id === run) box.replaceChildren(boardTable(b)); };
  load();
  return screen(backBtn(app), h("h2.title", {}, "Leaderboards"), h("p.sub", {}, "You are ranked only with players who use the same controls."),
    h("div.filters", {}, choice("Sky", LEVELS.map((l) => [l.id, l.name]), () => level, (v) => { level = v; load(); }),
      choice<"today" | "week" | "all">("Time", [["today", "Today"], ["week", "This week"], ["all", "All time"]], () => period, (v) => { period = v; load(); }),
      choice("Controls", (Object.keys(CHANNEL_LABEL) as Channel[]).map((c) => [c, CHANNEL_LABEL[c]]), () => channel, (v) => { channel = v; load(); })), box);
}

// ------------------------------------------------------------------ caregiver report
export function report(app: App) {
  const mine = app.api.player?.share_code ?? "";
  const input = h("input.text", { value: mine, "aria-label": "Share code", placeholder: "8-character share code", maxlength: 8 }) as HTMLInputElement;
  const out = h("div.report", {}), status = h("span.chip", { role: "status" }, "");
  const draw = (who: string, rows: ReportRow[], chip: string, live: boolean) => {
    status.textContent = chip; status.className = "chip " + (live ? "live" : "warn");
    const c1 = chart(), c2 = chart(), c3 = chart();
    out.replaceChildren(rows.length ? h("div", {},
      h("div.grid3", {}, h("div.panel", {}, h("h3", {}, "Score per flight"), c1), h("div.panel", {}, h("h3", {}, "Range of motion"), c2), h("div.panel", {}, h("h3", {}, "Reaction time (ms, approx.)"), c3)),
      h("div.panel", {}, h("div.row.spread", {}, h("h3", {}, `${who} · ${rows.length} ${rows.length === 1 ? "session" : "sessions"}`),
        h("div.row", {}, h("button.btn.small", { onclick: () => { download("pankh-report.pdf", toPdf(who, rows, sky), "application/pdf"); toast("Report saved as PDF", "good"); } }, "Export PDF"),
          h("button.btn.small", { onclick: () => { download("pankh-report.csv", "﻿" + toCsv(rows, sky), "text/csv"); toast("Report saved as CSV", "good"); } }, "Export CSV"))),
        h("div.scroll-x", {}, h("table.t", {}, h("tr", {}, ...["When", "Sky", "Controls", "Score", "Stars", "Time", "Accuracy", "Reaction", "Rests", "Saved"].map((x) => h("th", {}, x))),
          ...rows.slice(0, 50).map((r) => h("tr", { "data-flight": r.key }, h("td", {}, new Date(r.startedAt).toLocaleString()), h("td", {}, sky(r.level) + (r.mode === "free" ? " (free)" : r.mode === "challenge" ? " (challenge)" : "")), h("td", {}, CHANNEL_LABEL[r.channel as Channel] ?? r.channel), h("td", {}, String(r.score)), h("td", {}, "★".repeat(r.stars) || (r.completed ? "done" : "–")),
            h("td", {}, r.durationMs === null ? "–" : `${Math.round(r.durationMs / 1000)} s`), h("td", {}, r.accuracy === null ? "–" : `${Math.round(r.accuracy * 100)}%`), h("td", {}, r.reactionMs === null ? "–" : `${r.reactionMs.toFixed(0)} ms`), h("td", {}, String(r.restPrompts)), h("td", {}, r.synced ? "Synced" : "On this device")))))),
      h("p.note", {}, NOTE)) : h("p.note.big", {}, "No flights saved for this player yet. Finish a sky and the report appears here."));
    const ss = [...rows].reverse(), vals = (k: "romYaw" | "romPitch" | "reactionMs") => ss.map((r) => r[k]).filter((v): v is number => v !== null);
    if (rows.length) requestAnimationFrame(() => {
      lineChart(c1, [{ label: "score", color: "#ffd166", values: ss.map((r) => r.score) }]);
      lineChart(c2, [{ label: "left-right", color: "#5ce1e6", values: vals("romYaw") }, { label: "up-down", color: "#e08a1e", values: vals("romPitch") }]);
      lineChart(c3, [{ label: "reaction", color: "#ff8fab", values: vals("reactionMs") }]);
    });
  };
  const own = async () => {
    const p = activePlayer(), local = () => app.api.history.list(p.id);
    const chip = () => (local().every((f) => f.synced) && local().length ? "Synced" : "Saved on this device");
    draw(p.name, mergeReport(local(), []), chip(), chip() === "Synced");          // instantly, also offline
    await app.api.history.ready;
    draw(p.name, mergeReport(local(), []), chip(), chip() === "Synced");
    await app.api.sync();
    const code = app.api.player?.share_code;
    if (!code) return;
    if (!input.value) input.value = code;
    try { const r = await app.api.report(code); if (out.isConnected && input.value.toUpperCase() === code) draw(p.name, mergeReport(local(), r.sessions), chip(), chip() === "Synced"); } catch { /* offline: the local report is already on screen */ }
  };
  const load = async () => {
    const code = input.value.trim().toUpperCase();
    if (!code || code === app.api.player?.share_code) return own();
    out.replaceChildren(h("p.note", {}, "Loading…")); status.textContent = "";
    try { const r = await app.api.report(code); draw(r.handle, mergeReport([], r.sessions), "Shared report", true); }
    catch (e) { out.replaceChildren(h("p.note.big", {}, (e as { status?: number }).status === 404 ? "No player has that share code. Check the 8 letters and numbers." : "Another player's report needs a connection. Your own report works offline.")); }
  };
  own();
  return screen(backBtn(app), h("h2.title", {}, "Caregiver progress report"),
    h("p.sub", {}, "Share the code with a parent, caregiver or therapist so they can open this on their own device. No video, audio or real names."),
    h("div.row", {}, input, h("button.btn.small", { onclick: load }, "Show report"), status), out);
}

// ------------------------------------------------------------------ same game, different bodies
export function bodies(app: App) {
  const L = app.s.lang;
  const bars = (top: DiscoveryRecord["top"]) => { const c = chart(120); requestAnimationFrame(() => barChart(c, top.map((s) => ({ label: tr(SIGNAL_TEXT[s.name], L), value: s.score, color: s.usable ? "#ffd166" : "#5a5790" })))); return c; };
  const rowsOf = (r: DiscoveryRecord) => [h("div.mode", {}, modeL(app, r.mapping.mode)), ...describeL(app, r.mapping).map((x) => h("div.map-row", {}, h("span", {}, x.role), h("b", {}, x.how)))];
  const cards = bodyCards(), me = activePlayer();
  const when = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const real = cards.map(({ player, history }) => h("div.panel.body-card", { "data-player": player.id }, h("h4", {}, player.name), h("p.note", {}, `Discovered ${when(history[0].at)}`), ...rowsOf(history[0]), bars(history[0].top),
    history.length > 1 ? h("details", {}, h("summary", {}, `How it changed (${history.length} warm-ups)`), h("ul.history", {}, ...history.map((r) => h("li", {}, `${when(r.at)}: ${modeL(app, r.mapping.mode)}, ${describeL(app, r.mapping).map((x) => x.how).join(" · ")}`)))) : null,
    h("button.btn.small", { onclick: () => { removeCard(player.id); app.show("bodies"); }, "aria-label": `Remove ${player.name}` }, "Remove my card")));
  const demo = () => PERSONAS.map((p, i) => { const r = simulatePersona(p), t = BODIES_TEXT.personas[i]; return h("div.panel.body-card.demo", {}, h("span.chip.warn", {}, "Simulated example"), h("h4", {}, tr(t.name, L)), h("p.persona", {}, tr(t.desc, L)), ...rowsOf({ at: 0, mapping: r.mapping, top: [] }), bars([...r.scores].sort((a, b) => b.score - a.score).slice(0, 5))); });
  return screen(backBtn(app), h("h2.title", {}, u(app, "bodies")),
    choice("Cards", [[false, "Real players"], [true, "Demo examples"]], () => app.s.demoBodies, (v) => { app.s.demoBodies = v; app.saveSettings(); app.show("bodies"); }),
    app.s.demoBodies ? h("p.sub", {}, tr(BODIES_TEXT.intro, L)) : h("p.sub", {}, "Real Ability Discovery results from this device. Only nicknames, and only with each player's OK."),
    app.s.demoBodies ? h("div.bodies", {}, ...demo()) : real.length ? h("div.bodies", {}, ...real) : h("p.note.big", {}, "No cards yet. Do the warm-up, then choose “Add my card”."),
    h("div.menu", {}, card("spark", u(app, "discover"), `As ${me.name}`, () => app.show("discovery"), { cls: ".primary" }), card("people", "Change player", "Give someone else a turn", () => app.show("players"))));
}
export { channelL };
