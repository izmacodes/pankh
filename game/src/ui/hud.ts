/** In-game HUD: score, diyas, flock, feathers, level progress, assist meter, action meter, channel & engine chips. */
import type { App } from "../main";
import { $, h, toast } from "./dom";
import { CHANNEL_LABEL } from "./settings";
import { describeMapping } from "../adapt/abilityDiscovery";
import { icon, ic } from "./icons";
import type { ReadIntent } from "../input/intentBus";

export class Hud {
  private root = $("#hud");
  private els: Record<string, HTMLElement> = {};
  private lastDom = 0;
  private pip?: HTMLCanvasElement;
  private tutTimer = 0;
  constructor(private app: App) {}

  show(on: boolean) { this.root.classList.toggle("active", on); if (!on) this.root.innerHTML = ""; }

  build() {
    const a = this.app, g = a.game!;
    const e = (k: string, el: HTMLElement) => (this.els[k] = el);
    const ch = a.s.channel;
    const how = ch === "face" && a.s.mapping ? describeMapping(a.s.mapping).map((r) => `${r.role}: ${r.how}`).join(" · ") : CHANNEL_LABEL[ch];
    this.root.innerHTML = "";
    this.root.append(
      h("div.hud-tl", {},
        e("score", h("div.score", { "aria-label": "Score" }, "0")),
        h("div.stat", { "aria-label": "Diyas collected" }, h("span", { html: icon("diya", 20) }), e("diyas", h("span", {}, "0"))),
        h("div.stat", { "aria-label": "Birds freed" }, h("span", { html: icon("bird", 20) }), e("flock", h("span", {}, "0"))),
        e("feathers", h("div.feathers", { "aria-label": "Feathers left" }, "")),
      ),
      h("div.hud-tc", {},
        h("div.lvlname", {}, `${g.level.name}${g.opt.mode !== "journey" ? " · " + (g.opt.mode === "free" ? "Free Flight" : "Challenge") : ""}`),
        h("div.lvlbar", { role: "progressbar", "aria-label": "Level progress" }, e("prog", h("i"))),
      ),
      h("div.hud-tr", {},
        h("div.chip", { title: how }, h("span", { html: icon("gamepad", 18) }), CHANNEL_LABEL[ch]),
        e("eng", h("button.chip.live", { onclick: () => a.engine.toggle(), "aria-label": "Open engine panel" }, "AI")),
        h("button.btn.small", { onclick: () => a.togglePause(), "aria-label": "Pause" }, h("span", { html: icon("pause", 18) }), "Pause"),
      ),
      h("div.hud-l", { "aria-label": "Assist meter" },
        h("div.assist", { title: "Assist: how much the game is helping (adaptive difficulty)" }, e("assist", h("i"))),
        e("assistLbl", h("div.assist-label", {}, "ASSIST")),
      ),
      h("div.hud-bc", {},
        e("scanHint", h("div.scan-hint", { style: { display: g.opt.control === "scan" ? "" : "none" } }, "")),
        e("boost", h("div.boost-ready", {}, "")),
        e("meterWrap", h("div.action-meter", { title: "Your action signal", style: { display: a.face?.runtime?.mapping.action ? "" : "none" } }, e("meter", h("i")))),
      ),
    );
    if (a.source?.video || a.face) {
      this.pip = h("canvas", { width: 200, height: 150, "aria-hidden": "true" }) as HTMLCanvasElement;
      const wrap = h("div.pip", { title: "Camera (stays on this device)" });
      if (a.source?.video) { const v = a.source.video; v.setAttribute("aria-hidden", "true"); wrap.append(v); }
      wrap.append(this.pip, e("lost", h("div.lost", { style: { display: "none" } }, "Face not visible")));
      this.root.append(wrap);
    } else this.pip = undefined;
  }

  update(now: number, intent: ReadIntent) {
    if (now - this.lastDom < 90) return;
    this.lastDom = now;
    const a = this.app, g = a.game!, s = g.stats;
    this.els.score.textContent = String(s.score);
    this.els.diyas.textContent = `${s.diyas}/${s.diyasTotal}`;
    this.els.flock.textContent = `${s.freed}${s.cagesTotal ? "/" + s.cagesTotal : ""}`;
    const fk = g.noFail ? "nofail" : String(g.feathers);
    if (this.els.feathers.dataset.k !== fk) {
      this.els.feathers.dataset.k = fk;
      this.els.feathers.innerHTML = g.noFail ? "∞ practice — no fail" : icon("feather", 24).repeat(Math.max(0, g.feathers));
      this.els.feathers.setAttribute("aria-label", g.noFail ? "Practice sky: you cannot fail" : `${g.feathers} feathers left`);
    }
    (this.els.prog as HTMLElement).style.width = `${g.progress * 100}%`;
    (this.els.assist as HTMLElement).style.height = `${g.dda.assist * 100}%`;
    this.els.assistLbl.textContent = g.dda.locked ? "ASSIST · LOCKED" : `ASSIST ${Math.round(g.dda.assist * 100)}%`;
    this.els.boost.textContent = g.opt.control === "scan" ? "" : g.boostT > 0 ? "BOOST!" : g.boostCd > 0 ? "boost recharging…" : "boost ready";
    const st = a.engineStats();
    this.els.eng.textContent = st ? `${st.source === "edge" ? "Edge " + st.device : "Browser AI"} · ${st.latP50.toFixed(0)} ms · ${st.rateHz.toFixed(0)} Hz` : (intent.src === "none" ? "No camera AI in use" : `Input: ${intent.src}`);
    const out = a.face?.lastOut;
    if (out) (this.els.meter as HTMLElement).style.width = `${Math.round(out.actionLevel * 100)}%`;
    if (g.opt.control === "scan") this.els.scanHint.textContent = `Lane ${["left", "middle", "right"][a.scan.index]} is lit — press to choose`;
    this.drawPip();
  }

  private drawPip() {
    const c = this.pip, f = this.app.face?.last;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!f?.landmarks) return;
    ctx.fillStyle = "#5ce1e6";
    const L = f.landmarks;
    for (let i = 0; i < L.length; i += 2) { ctx.beginPath(); ctx.arc(L[i] * c.width, L[i + 1] * c.height, 2, 0, 7); ctx.fill(); }
  }

  faceLost(lost: boolean) { const el = this.els.lost; if (el) el.style.display = lost ? "" : "none"; }

  tutorial(text: string) {
    this.root.querySelector(".tutorial")?.remove();
    const t = h("div.tutorial", { role: "status" }, text);
    this.root.append(t);
    clearTimeout(this.tutTimer);
    this.tutTimer = window.setTimeout(() => t.remove(), 4500);
  }

  rest() {
    toast("You've been flying a while — the sky slowed down 15%. Take a rest any time (pause).", "warn", 7000);
  }

  setPaused(paused: boolean, reason: string) {
    const a = this.app;
    const root = $("#screen");
    if (!paused) { root.className = "screen"; root.innerHTML = ""; return; }
    root.className = "screen active";
    root.innerHTML = "";
    root.append(h("div.panel.modal", { style: { margin: "auto", textAlign: "center", width: "min(460px, 100%)" }, role: "dialog", "aria-label": "Paused" },
      h("h2.title", {}, reason === "face" ? "Where did you go?" : "Paused"),
      h("p.sub", {}, reason === "face" ? "I can't see your face. Come back into view and the game resumes by itself." : "Resume with any channel: press Space, hold your switch, say “go”, or hold your action signal."),
      h("div.menu", { style: { gridTemplateColumns: "1fr" } },
        h("button.btn", { onclick: () => a.togglePause(false) }, ic("play"), "Resume"),
        h("button.btn", { onclick: () => { a.togglePause(false); a.startLevel(a.levelIdx, a.mode); } }, ic("restart"), "Restart sky"),
        h("button.btn", { onclick: () => a.engine.toggle() }, ic("bolt"), "Engine panel (Intel)"),
        h("button.btn", { onclick: () => { a.fatigue.simulated = true; a.togglePause(false); } }, ic("relax"), "Demo: rest suggestion"),
        h("button.btn", { onclick: () => a.quitToMenu() }, ic("home"), "Quit to menu"),
      ),
    ));
    a.scanner.enabled = a.scanMenusWanted();
    a.scanner.reset();
  }
}
