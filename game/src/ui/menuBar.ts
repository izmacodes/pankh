/** The always-honest status bar: what drives the menus, whether the camera or microphone is on, and how to stop each. */
import type { App } from "../main";
import { $, h } from "./dom";
import { icon } from "./icons";
import { ENGINE_LABEL } from "../input/speechListener";

export class MenuBar {
  private root = $("#menubar");
  private last = 0; private key = "";
  constructor(private app: App) {}

  buttons() { return [...this.root.querySelectorAll<HTMLElement>("button")].filter((b) => b.offsetParent !== null); }
  tick(now: number) { if (now - this.last > 300) { this.last = now; this.refresh(); } }

  refresh() {
    const a = this.app, s = a.s, quiet = a.scanner.isQuiet(performance.now());
    const playing = a.screen === "playing" && !a.game?.paused;
    const cam = !!a.source, v = a.listener;
    const faceName = s.channel === "eyes" ? "eyes" : s.channel === "face" ? "face" : "head";
    const mode = s.scanMenus ? "scan" : s.faceMenus && cam ? faceName : s.voiceControl && v.state === "listening" ? "voice" : "mouse / keyboard";
    const key = [mode, quiet && mode !== "mouse / keyboard", playing, cam, v.state, v.engine, v.isOpen, v.isMuted, a.narrator.busy, a.voiceResting, s.voiceMode, s.voiceControl, a.screen === "loading"].join();
    if (key === this.key) return;
    this.key = key;
    this.root.replaceChildren();
    if (a.screen === "loading") return;
    const chip = (cls: string, ico: string, text: string, btn?: HTMLElement) => h("div.mb-chip" + cls, {}, h("span", { html: icon(ico, 18) }), h("span", {}, text), btn ?? null);
    if (!playing) this.root.append(mode === "scan"
      ? chip(".on", "switch", quiet ? "Menu scanning paused while you use the mouse or keys" : s.channel === "eyes" || s.mapping?.mode === "scan" && s.channel === "face" ? "Menu scanning on · use your signal to choose" : "Menu scanning on · press your switch to choose", h("button", { onclick: () => a.stopScanning() }, "Stop scanning"))
      : chip("", mode === "voice" ? "mic" : mode === "mouse / keyboard" ? "keyboard" : "head", `Menus: ${mode}${quiet && mode === faceName ? " (paused while you use the mouse or keys)" : ""}`,
        ["face", "head", "eyes"].includes(s.channel) && s.mapping && !(s.faceMenus && cam) ? h("button", { onclick: () => { s.faceMenus = true; a.ensureSource().then(() => a.setupMenuInputs()).catch(() => { s.faceMenus = false; a.caption("Camera unavailable", "warn"); }); } }, `Use ${faceName} for menus`) : undefined));
    if (cam) this.root.append(chip(".cam", "eye", "Camera on", playing ? undefined : h("button", { onclick: () => a.stopCamera() }, "Turn camera off")));
    const talking = a.narrator.busy ? h("button", { onclick: () => a.narrator.stop(), "aria-label": "Skip what PANKH is saying" }, "Skip") : undefined;
    if (v.state === "off") this.root.append(chip(".mic", talking ? "speaker" : "mic", talking ? "PANKH is speaking…" : "Mic off", talking ?? (playing ? undefined : h("button", { onclick: () => a.setVoiceControl(true) }, "Voice on"))));
    else this.root.append(chip(".mic" + (v.state === "listening" && v.isOpen ? ".on" : ""), "mic",
      a.voiceResting ? "Voice resting · say “voice on”" : v.state === "listening" && v.isMuted ? "PANKH is speaking…" : v.state === "starting" ? "Starting voice…" : v.state === "failed" ? `Voice unavailable: ${v.error}` : `${s.voiceMode === "ptt" && !v.isOpen ? "Hold V to talk" : s.voiceMode === "wake" ? "Listening for “Pankh …”" : "Listening"} · ${v.engine ? ENGINE_LABEL[v.engine] : ""}`,
      talking ?? (playing ? undefined : h("button", { onclick: () => a.setVoiceControl(false) }, a.voiceResting ? "Turn mic off" : "Voice off"))));
  }
}

/** "Show numbers": a badge on every button; saying the number presses it. */
export class NumberBadges {
  private layer = h("div#numbers", { "aria-hidden": "true" });
  private els: HTMLElement[] = []; private last = 0; private held = false;
  constructor() { $("#ui").append(this.layer); }
  show(els: HTMLElement[]) { this.els = els; this.held = true; this.draw(); }
  hide() { this.els = []; this.held = false; this.layer.replaceChildren(); }
  /** Keeps badges on their buttons while scrolling or changing screen. `all` = number everything. */
  tick(now: number, all: (() => HTMLElement[]) | null) {
    if (now - this.last < 150) return;
    this.last = now;
    if (this.held && this.els.length && this.els.every((e) => e.isConnected)) { this.draw(); return; }
    this.held = false;
    if (!all) { if (this.layer.childElementCount) this.hide(); return; }
    this.els = all(); this.draw();
  }
  private draw() {
    this.layer.replaceChildren(...this.els.map((e, i) => { const r = e.getBoundingClientRect(); return r.bottom < 0 || r.top > innerHeight ? h("i") : h("span.num", { style: { transform: `translate(${Math.max(2, r.left - 8)}px, ${Math.max(2, r.top - 8)}px)` } }, String(i + 1)); }));
  }
}
