/** Challenge: up to four people on this device take turns on the same sky, then see how each of them flew. */
import type { App } from "../main";
import { h, fmt } from "./dom";
import { ic } from "./icons";
import { backBtn, choice, controlsSummary, describeL, channelL, hasControls, screen } from "./common";
import { practiceArea } from "./practice";
import { LEVELS } from "../core/levels";
import { activePlayer, addPlayer, playerById, players } from "../data/profiles";
import { MAX_PLAYERS, standings } from "../data/match";
import { loadSettings, type Settings } from "./settings";

let picked: string[] = [], sky = 0;

/** Controls of any player on this device, in a few words, without switching to them. */
function summaryOf(app: App, id: string): { text: string; ready: boolean } {
  const s: Settings = id === activePlayer().id ? app.s : loadSettings(id), as = { s } as App;
  const ready = hasControls(as);
  return { text: !ready ? "No controls yet" : s.mapping && ["face", "head", "eyes"].includes(s.channel) ? controlsSummary(as) : channelL(app, s.channel), ready };
}

// ------------------------------------------------------------------ lobby
export function match(app: App) {
  const all = players(), me = activePlayer();
  picked = picked.filter((id) => all.some((p) => p.id === id));
  if (!picked.length) picked = [me.id];
  const name = h("input.text", { maxlength: 24, placeholder: "Nickname", "aria-label": "New player's nickname" }) as HTMLInputElement;
  const add = () => { const p = addPlayer(name.value); if (picked.length < MAX_PLAYERS) picked.push(p.id); app.show("match"); };
  name.onkeydown = (e) => { if (e.key === "Enter") add(); };
  const setUp = (id: string, to: "discovery" | "manual") => () => { app.lobbyHost ||= activePlayer().id; app.switchPlayer(id, true); app.forMatch = true; app.show(to); };
  const card = (id: string) => {
    const p = playerById(id)!, on = picked.includes(id), c = summaryOf(app, id), full = !on && picked.length >= MAX_PLAYERS;
    return h("div.panel.duel-card" + (on ? ".on" : ""), { "data-player": id },
      h("div.row.spread", {}, h("h3", {}, on ? h("span.badge.turn", {}, String(picked.indexOf(id) + 1)) : null, p.name),
        h("button.btn.small" + (on ? ".on" : ""), { "aria-pressed": String(on), disabled: full, onclick: () => { picked = on ? picked.filter((x) => x !== id) : [...picked, id]; app.show("match"); }, "aria-label": on ? `${p.name} is playing` : `Let ${p.name} play` }, on ? "✓ Playing" : "Join")),
      h("p" + (c.ready ? "" : ".warn-text"), {}, c.text),
      h("div.row", {}, h("button.btn.small", { onclick: setUp(id, "discovery"), "aria-label": `Discover controls for ${p.name}` }, ic("spark", 18), "Discover controls"),
        h("button.btn.small", { onclick: setUp(id, "manual"), "aria-label": `Other controls for ${p.name}` }, "Other ways")));
  };
  const waiting = picked.filter((id) => !summaryOf(app, id).ready).map((id) => playerById(id)!.name), n = picked.length;
  return screen(backBtn(app), h("h2.title", {}, "Challenge"), h("p.sub", {}, "Take turns on the same sky, each with your own controls. Difficulty is the same for everyone."),
    h("div.grid2.duel", {}, ...all.map((p) => card(p.id)),
      h("div.panel.duel-card.new", {}, h("h3", {}, "Add player"), h("p", {}, `Up to ${MAX_PLAYERS} can fly in one Challenge.`), h("div.row", {}, name, h("button.btn.small", { onclick: add, "data-say": "add player" }, "Add player")))),
    h("div.filters", {}, choice("Sky", LEVELS.map((l, i) => [i, l.name]), () => sky, (v) => { sky = v; })),
    h("div.menu.one", {}, h("button.btn.primary", { disabled: !n || waiting.length > 0, onclick: () => app.startMatch(picked, sky), "data-say": "start|start challenge" }, ic("trophy", 30),
      h("span", {}, n > 1 ? `Start: ${n} players` : "Start on my own", h("small", {}, waiting.length ? `${waiting.join(" and ")} still need${waiting.length === 1 ? "s" : ""} controls` : n > 1 ? "You pass the game on after each flight" : "Add a player to compare")))));
}

// ------------------------------------------------------------------ handing over
export function turn(app: App) {
  const m = app.match; if (!m) return match(app);
  const p = activePlayer(), n = m.turn + 1;
  return screen(backBtn(app), h("div.panel.controls-card", {},
    h("p.note", {}, `Turn ${n} of ${m.players.length} · ${LEVELS[m.level].name}`),
    h("h2.title", {}, `${p.name}, it's your turn`),
    h("div.mode", {}, ["face", "head", "eyes"].includes(app.s.channel) && app.s.mapping ? describeL(app, app.s.mapping).map((r) => r.how).join(" · ") : channelL(app, app.s.channel)),
    m.ghosts.length ? h("p.note", {}, `${m.ghosts.map((g) => g.name).join(" and ")} will fly with you as ${m.ghosts.length === 1 ? "a ghost bird" : "ghost birds"}.`) : null,
    practiceArea(app),
    h("div.menu.one", {}, h("button.btn.primary", { onclick: () => app.startLevel(m.level, "challenge"), "data-say": "start my flight|start|fly" }, ic("bird", 30), "Start my flight"))));
}

// ------------------------------------------------------------------ comparison
export function compare(app: App, id?: string) {
  const all = app.api.history.list().filter((f) => f.matchId), key = id ?? all[0]?.matchId;
  const rows = standings(all.filter((f) => f.matchId === key));
  if (!rows.length) return screen(backBtn(app), h("h2.title", {}, "Challenge results"), h("p.note.big", {}, "No finished Challenge on this device yet."));
  const top = rows.filter((r) => r.rank === 1), level = LEVELS[rows[0].level - 1];
  const cell = (label: string, v: string, best = false) => h("div.cmp" + (best && rows.length > 1 ? ".best" : ""), {}, h("b", {}, v), h("span", {}, label));
  return screen(backBtn(app), h("h2.title", {}, rows.length === 1 ? `${rows[0].name}'s flight` : top.length > 1 ? `A tie: ${top.map((r) => r.name).join(" and ")}` : `${top[0].name} wins!`),
    h("p.sub", {}, `${level.name} · same sky, same difficulty, everyone's own controls`),
    h("div.compare", { role: "list" }, ...rows.map((r) => h("div.panel.cmp-row" + (r.rank === 1 ? ".first" : ""), { role: "listitem", "data-player": r.player },
      h("div.cmp-who", {}, h("span.badge.turn", {}, String(r.rank)), h("div", {}, h("h3", {}, r.name), h("p", {}, r.controls || channelL(app, r.channel)))),
      cell("score", String(r.score), r.best.score),
      cell(r.completed ? "time" : "stopped early", `${fmt(r.durationMs / 1000)} s`, r.best.time),
      cell("accuracy", r.accuracy == null ? "–" : `${Math.round(r.accuracy * 100)}%`, r.best.accuracy),
      cell("reaction", r.reactionMs === null ? "–" : `${fmt(r.reactionMs)} ms`, r.best.reaction),
      cell("stars", "★".repeat(r.stars) || "–")))),
    h("p.note", {}, "Gold marks the best in each column. Accuracy is the share of diyas, rings and birds that were reached. Everyone's flight is also in their own report and on the leaderboard."),
    h("div.menu", {},
      h("button.btn.primary", { onclick: () => { const ids = (app.match?.players ?? rows.map((r) => r.player)).filter((x) => playerById(x)); app.startMatch(ids, rows[0].level - 1); }, "data-say": "play again|again" }, ic("restart"), "Play again"),
      h("button.btn", { onclick: () => app.show("match") }, ic("people"), "Change players or sky"),
      h("button.btn", { onclick: () => app.show("leaderboard"), "data-say": "leaderboard" }, ic("trophy"), "Leaderboards"),
      h("button.btn", { onclick: () => app.show("menu") }, ic("home"), "Menu")));
}
