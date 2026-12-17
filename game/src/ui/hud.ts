/** In-game HUD: goals and progress to the gate, score and streak, hints, co-op panels, messages. */
import type * as THREE from "three";
import type { App } from "../main";
import { $, h, toast } from "./dom";
import { icon, ic } from "./icons";
import { drawFaceDots } from "./faceDots";
import { UI, LEVEL_TEXT, CHANNEL_TEXT, GOAL_TEXT, tr } from "../i18n";
import { controlHint } from "./practice";
import { multiplier } from "../core/game";
import { ghostAt, ordinal, placeNow } from "../core/ghost";
import type { ReadIntent } from "../input/intentBus";

const GOAL_ICON = { diyas: "diya", birds: "bird", rings: "switch", gate: "star" } as const;

export class Hud {
  private root = $("#hud");
  private els: Record<string, HTMLElement> = {};
  private lastDom = 0;
  private pip?: HTMLCanvasElement;
  private timers: Record<string, number> = {};
  private lit = [0, 0];
  constructor(private app: App) {}

  show(on: boolean) { this.root.classList.toggle("active", on); if (!on) { this.root.innerHTML = ""; this.els = {}; } }

  build() {
    const a = this.app, g = a.game!, L = a.s.lang, ch = a.dbChannel();
    const e = (k: string, el: HTMLElement) => (this.els[k] = el);
    this.root.innerHTML = ""; this.els = {};
    const goals = g.objectives();
    const name = tr(LEVEL_TEXT[g.level.id].name, L) + (g.opt.mode === "journey" ? "" : " · " + (a.daily ? "Daily challenge" : tr(g.endless ? UI.free : UI.challenge, L)));
    const coopPanel = (n: 1 | 2, job: string) => e(`p${n}`, h(`div.coop-panel.p${n}`, { "data-player": String(n) }, h("div.coop-name", {}, h("span.badge", {}, `P${n}`), a.s.coopNames[n - 1]), h("div.coop-job", {}, job), h("span.ctl-meter", {}, e(`pm${n}`, h("i"))), e(`ps${n}`, h("div.coop-stat", {}, ""))));
    this.root.append(
      h("div.hud-tl", {},
        e("score", h("div.score", { "aria-label": "Score" }, "0")), e("combo", h("div.combo", {}, "")),
        ...goals.filter((o) => o.id !== "gate").map((o) => e("goal-" + o.id, h("div.stat", { "data-goal": o.id }, h("span", { html: icon(GOAL_ICON[o.id], 20) }), h("span.n", {}, `0/${o.need}`)))),
        g.endless ? e("freeStat", h("div.stat", {}, h("span", { html: icon("diya", 20) }), h("span.n", {}, "0"))) : null,
        e("feathers", h("div.feathers", {}, "")), e("power", h("div.powers", {}, ""))),
      h("div.hud-tc", {}, h("div.lvlname", {}, name),
        g.endless ? e("dist", h("div.lvlname", {}, "0 m")) : h("div.lvlbar", { role: "progressbar", "aria-label": "Progress to the lantern gate" }, e("prog", h("i")), ...a.ghosts.map((b, i) => e("gh" + i, h("span.racer", { title: b.name, style: { "--rc": "#" + b.color.toString(16).padStart(6, "0") } }, b.name.slice(0, 1).toUpperCase()))), a.ghosts.length ? e("me", h("span.racer.me", { title: "You" }, "●")) : null, h("span.gate-mark", { html: icon("star", 18) })),
        a.ghosts.length ? e("place", h("div.place", { role: "status", "aria-live": "off" }, "")) : null),
      h("div.hud-tr", {},
        h("div.chip", {}, h("span", { html: icon("gamepad", 18) }), tr(CHANNEL_TEXT[ch], L)),
        e("eng", h("button.chip.live", { onclick: () => a.engine.toggle(), "aria-label": "Open engine panel" }, "AI")),
        h("button.btn.small", { onclick: () => a.togglePause(), "aria-label": tr(UI.pause, L) }, h("span", { html: icon("pause", 18) }), tr(UI.pause, L))),
      h("div.hud-l", {}, h("div.assist", { title: "How much the game is helping" }, e("assist", h("i"))), e("assistLbl", h("div.assist-label", {}, "ASSIST"))),
      h("div.hud-bc", {},
        e("scanHint", h("div.scan-hint", { style: { display: g.opt.control === "scan" ? "" : "none" } }, "")),
        e("boost", h("div.boost-ready", {}, "")),
        h("div.action-meter", { style: { display: a.face?.runtime?.mapping.action && !g.opt.coop ? "" : "none" } }, e("meter", h("i"))),
        g.opt.coop ? e("charkhi", h("div.charkhi", { "aria-hidden": "true" }, h("i"))) : h("div.hints", {}, controlHint(a, ch))),
      h("div.floaters", { "aria-hidden": "true" }));
    if (g.opt.coop) this.root.append(coopPanel(1, "Kite · steer"), coopPanel(2, "Charkhi · height + boost"));
    if (a.face && a.bus.has("face")) {
      this.pip = h("canvas.dots", { width: 240, height: 180, "aria-hidden": "true" }) as HTMLCanvasElement;
      this.root.append(h("div.pip", { title: "Face dots only. Your camera image is never shown" }, this.pip, e("lost", h("div.lost", { style: { display: "none" } }, "Face not visible"))));
    } else this.pip = undefined;
    if (!g.endless) this.card("intro", h("div.goal-card", { role: "status" }, h("h3", {}, name), h("p", {}, tr(GOAL_TEXT[g.level.id], L)),
      h("div.goal-row", {}, ...goals.map((o) => h("span", {}, h("span", { html: icon(GOAL_ICON[o.id], 26) }), o.id === "gate" ? "Gate" : `${o.need} ${o.id}`)))), 5000);
    else this.banner("Free Flight", "Fly as long as you like. Pause to finish.");
  }

  update(now: number, intent: ReadIntent) {
    const a = this.app, g = a.game!, s = g.stats;
    if (!this.els.score) return;
    if (intent.players) intent.players.forEach((p, i) => {
      const v = Math.max(Math.abs(p.steer), p.action ? 1 : 0);
      this.lit[i] = Math.max(i === 1 && a.s.coopP2 === "switch" && p.steer < 0 ? 0 : v, this.lit[i] - 0.05);
      this.els[`pm${i + 1}`].style.transform = `scaleX(${Math.min(1, this.lit[i]).toFixed(2)})`;
      this.els[`p${i + 1}`].classList.toggle("lit", this.lit[i] > 0.4);
    });
    if (now - this.lastDom < 90) return;
    this.lastDom = now;
    const L = a.s.lang, set = (k: string, t: string) => { const el = this.els[k]; if (el && el.textContent !== t) el.textContent = t; };
    set("score", String(s.score));
    const mul = multiplier(g.combo);
    set("combo", mul > 1 ? `×${mul} · ${g.combo} in a row` : "");
    for (const o of g.objectives()) { const el = this.els["goal-" + o.id]; if (el) { el.querySelector(".n")!.textContent = `${o.have}/${o.need}${o.done ? " ★" : ""}`; el.classList.toggle("done", o.done); } }
    if (g.endless) { this.els.freeStat.querySelector(".n")!.textContent = String(s.diyas); set("dist", `${Math.round(g.distance)} m`); }
    const fk = g.noFail ? "nofail" : String(g.feathers);
    if (this.els.feathers.dataset.k !== fk) {
      this.els.feathers.dataset.k = fk;
      this.els.feathers.innerHTML = g.noFail ? tr(UI.noFail, L) : icon("feather", 24).repeat(Math.max(0, g.feathers));
      this.els.feathers.classList.toggle("stat", g.noFail); this.els.feathers.classList.toggle("nofail", g.noFail);
      this.els.feathers.setAttribute("aria-label", g.noFail ? "You cannot fail here" : `${g.feathers} feathers left`);
    }
    if (this.els.prog) this.els.prog.style.transform = `scaleX(${g.progress})`;
    if (a.ghosts.length && this.els.me) {
      const zs = a.ghosts.map((b) => ghostAt(b, s.timeMs).z), at = (z: number) => `${Math.max(0, Math.min(1, -z / g.level.length)) * 100}%`;
      zs.forEach((z, i) => { this.els["gh" + i].style.left = at(z); }); this.els.me.style.left = at(g.bird.z);
      set("place", `${ordinal(placeNow(g.bird.z, zs))} of ${zs.length + 1}`);
    }
    set("power", [g.shield ? "◆ Shield" : "", g.magnetT > 0 ? `U Magnet ${Math.ceil(g.magnetT)} s` : "", g.doubleT > 0 ? `★ Double points ${Math.ceil(g.doubleT)} s` : ""].filter(Boolean).join("   "));
    this.els.assist.style.height = `${g.dda.assist * 100}%`;
    set("assistLbl", g.dda.locked ? `${tr(UI.assist, L)} locked` : `${tr(UI.assist, L)} ${Math.round(g.dda.assist * 100)}%`);
    set("boost", g.opt.control === "scan" ? "" : g.boostT > 0 ? tr(UI.boosting, L) : g.boostCd > 0 ? tr(UI.boostCharging, L) : tr(UI.boostReady, L));
    const st = a.engineStats();
    set("eng", st && a.source ? `${st.source === "edge" ? "Edge " + st.device : "Browser AI"} · ${st.latP50.toFixed(0)} ms · ${st.rateHz.toFixed(0)} Hz` : "Intel Engine");
    if (a.face?.lastOut) this.els.meter.style.width = `${Math.round(a.face.lastOut.actionLevel * 100)}%`;
    if (g.opt.control === "scan") set("scanHint", tr(UI.laneLit, L, { lane: tr([UI.laneL, UI.laneM, UI.laneR][a.scan.index], L) }));
    if (g.opt.coop) {
      set("ps1", `${s.coop.p1.dodges} dodges · ${s.coop.p1.items} collected`); set("ps2", `${s.coop.p2.boosts} boosts · ${s.coop.p2.items} collected`);
      if (!a.s.reducedMotion) (this.els.charkhi.firstChild as HTMLElement).style.transform = `rotate(${((now / 4) * (intent.players?.[1].steer ?? 0)) % 360}deg)`;
    }
    if (this.pip) drawFaceDots(this.pip, a.face?.last?.landmarks, !!a.face?.last?.face);
  }

  /** "+20" (or "+20 P1") where the thing was collected. */
  float(at: THREE.Vector3, points: number, by: 0 | 1 | 2, word = "") {
    const box = this.root.querySelector(".floaters"); if (!box) return;
    const v = at.clone().project(this.app.world.camera);
    if (v.z > 1) return;
    const el = h("span.float" + (by ? `.p${by}` : ""), { style: { left: `${Math.max(8, Math.min(92, (v.x * 0.5 + 0.5) * 100))}%`, top: `${Math.max(12, Math.min(80, (0.5 - v.y * 0.5) * 100))}%` } }, `${word ? word + " " : ""}+${points}${by ? ` P${by}` : ""}`);
    box.append(el);
    while (box.children.length > 6) box.firstElementChild!.remove();
    setTimeout(() => el.remove(), 900);
  }
  goal(id: string) { const el = this.els["goal-" + id]; el?.classList.remove("pop"); void el?.offsetWidth; el?.classList.add("pop"); }
  private card(key: string, el: HTMLElement, ms: number) {
    this.root.querySelector(`[data-card="${key}"]`)?.remove();
    el.dataset.card = key; this.root.append(el);
    clearTimeout(this.timers[key]); this.timers[key] = window.setTimeout(() => el.remove(), ms);
  }
  banner(title: string, sub: string) { this.root.querySelector('[data-card="tut"]')?.remove(); this.card("banner", h("div.banner", { role: "status" }, h("b", {}, title), sub ? h("span", {}, sub) : null), 4200); }
  tutorial(text: string) { if (this.root.querySelector('[data-card="intro"]')) { setTimeout(() => { if (this.app.game?.state === "playing") this.tutorial(text); }, 2500); return; } this.card("tut", h("div.tutorial", { role: "status" }, text), 4500); }
  wind(dir: number) { this.card("wind", h("div.wind" + (dir > 0 ? ".right" : ".left"), {}, dir > 0 ? "Wind → steer left" : "← Wind: steer right"), 2200); }
  faceLost(lost: boolean) { const el = this.els.lost; if (el) el.style.display = lost ? "" : "none"; }
  rest() { toast("You've been flying a while. The sky is 15% slower now. You can rest, or redo your warm-up, from the pause menu.", "warn", 9000); }

  setPaused(paused: boolean, reason: string) {
    const a = this.app, g = a.game, L = a.s.lang, root = $("#screen");
    root.className = paused ? "screen active" : "screen"; root.innerHTML = "";
    if (paused) {
      const btn = (i: string, t: string, f: () => void, say?: string) => h("button.btn", { onclick: f, "data-say": say }, ic(i), t);
      root.append(h("div.panel.modal", { role: "dialog", "aria-label": "Paused", lang: L },
        h("h2.title", {}, tr(reason === "face" ? UI.where : UI.paused, L)), h("p.sub", {}, tr(reason === "face" ? UI.faceGone : UI.resumeHow, L)),
        h("div.menu.one", {},
          btn("play", tr(UI.resume, L), () => a.togglePause(false)),
          g?.endless ? btn("star", tr(UI.finish, L), () => { a.togglePause(false); g.finish(); }, "finish") : null,
          a.match ? null : btn("restart", tr(UI.restart, L), () => a.startLevel(a.levelIdx, a.mode), "restart"),
          a.restPrompts && a.s.channel === "face" ? btn("spark", "Redo my warm-up", () => { a.quitToMenu(); a.show("discovery"); }) : null,
          btn("bolt", tr(UI.engine, L), () => a.engine.toggle(true), "engine panel"),
          btn("home", tr(UI.quit, L), () => a.quitToMenu(), "quit"))));
    }
    a.scanner.enabled = a.s.scanMenus; a.scanner.wake(); a.scanner.reset(); a.stepper.reset(); a.bar.refresh();
  }
}
