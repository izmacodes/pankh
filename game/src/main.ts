/**
 * PANKH — "the game that learns your body".
 * App orchestrator: input channels → Intent Bus → gameplay; perception (browser MediaPipe or the
 * OpenVINO Edge Engine) → Ability Discovery / mapping; adaptation (DDA, calibration, rest
 * suggestions); audio/captions; metrics → API (offline-queued).
 */
import "./ui/styles.css";
import * as THREE from "three";
import { World } from "./core/scene";
import { BirdView, CharkhiString, FlockView, LaneMarkers, Particles, animateEntity, makeEntityMesh, makeBlobShadow, makeGate } from "./core/views";
import { Game, type GameMode, type GameEvent } from "./core/game";
import { LEVELS } from "./core/levels";
import { AudioEngine, Narrator, SpatialBeacons } from "./audio/audio";
import { IntentBus, type ReadIntent } from "./input/intentBus";
import { KeyboardProvider } from "./input/providers/keyboard";
import { GamepadProvider } from "./input/providers/gamepad";
import { SwitchProvider } from "./input/providers/switchScan";
import { MediaPipeFaceSource, preloadFaceModel } from "./input/providers/mediapipeFace";
import { EdgeEngineSource } from "./input/providers/edgeEngine";
import { FaceChannel } from "./input/providers/faceChannel";
import { VoiceProvider } from "./input/providers/voice";
import { SpeechListener } from "./input/speechListener";
import { matchCommand } from "./input/voiceCommands";
import { interpret, buttonLabel } from "./ui/voiceNav";
import type { SignalSource, EngineStats } from "./input/providers/signalSource";
import type { ControlMapping, ControlMode } from "./adapt/abilityDiscovery";
import { ScanController } from "./adapt/scanning";
import { FatigueMonitor } from "./adapt/fatigue";
import { ApiClient, type MetricRow } from "./api/client";
import { loadSettings, saveSettings, applyA11yClasses, type Settings, type Channel } from "./ui/settings";
import { MenuScanner } from "./ui/menuScanner";
import { $, h, toast } from "./ui/dom";
import * as Screens from "./ui/screens";
import { EnginePanel } from "./ui/enginePanel";
import { Hud } from "./ui/hud";
import { T, CHEERS, COMFORT, LEVEL_TEXT, TUTORIAL_TEXT, STICKER_TEXT, completeLine, tr, pick, LANG_BCP47, type Line } from "./i18n";
import { BIRD_PALETTES, loadProgress, recordRun, unlock, type Sticker } from "./ui/progress";

export type ScreenName = "loading" | "menu" | "discovery" | "controls" | "manual" | "calib" | "levels" | "coop" | "playing" | "results" | "settings" | "leaderboard" | "report" | "about" | "bodies" | "stickers" | "mybird";

export class App {
  canvas = $("#gl") as HTMLCanvasElement;
  world = new World(this.canvas);
  bird = new BirdView(this.world.scene);
  flock = new FlockView(this.world.scene);
  particles = new Particles(this.world.scene);
  lanes = new LaneMarkers(this.world.scene);
  charkhi = new CharkhiString(this.world.scene);
  shadow = makeBlobShadow();
  gate?: THREE.Group;
  audio = new AudioEngine();
  beacons = new SpatialBeacons(this.audio);
  narrator = new Narrator();
  s: Settings = loadSettings();
  api = new ApiClient();
  bus = new IntentBus();
  edge: EdgeEngineSource;
  edgeUp = false;
  source?: SignalSource;
  face?: FaceChannel;
  voice?: VoiceProvider;
  scanner = new MenuScanner($("#ui"));
  scan = new ScanController();
  fatigue = new FatigueMonitor();
  hud = new Hud(this);
  engine: EnginePanel;
  game?: Game;
  views = new Map<number, THREE.Object3D>();
  screen: ScreenName = "loading";
  levelIdx = 0;
  mode: GameMode = "journey";
  session?: string;
  private metricBuf: MetricRow[] = [];
  private lastMetric = 0;
  private lastFlush = 0;
  private pausedByFace = false;
  private finishing?: Game;
  private menuBird = { x: 0, y: 1.2, z: 0 };
  private last = performance.now();
  fps = 60;
  private fpsAcc = 0; private fpsN = 0; private lowFpsFor = 0;
  private blinkState = false;
  private blinkCount = 0;
  liveSignalsCb: ((f: import("./input/providers/signalSource").SourceFrame) => void) | null = null;
  inputsFor: Channel | null = null;
  listener = new SpeechListener();
  private coachLast: Record<string, number> = {};
  private pinnedFor = 0;
  private lastBoostMs = 0;

  constructor() {
    if (this.s.voiceRate === 0.95) this.s.voiceRate = 1;   // old default → natural speed for recorded clips
    if ((this.s.lang as string) !== "en") { this.s.lang = "en"; saveSettings(this.s); }   // English only
    this.edge = new EdgeEngineSource(this.s.engineUrl);
    this.engine = new EnginePanel(this);
    applyA11yClasses(this.s);
    this.applyAudioSettings();
    this.audio.onCaption = (t, k) => this.caption(t, k);
    this.narrator.onSpeak = (t) => this.caption(t, "say");
    this.narrator.onBusy = (busy) => this.audio.duck(busy);
    this.bird.setPalette(this.world.scene, BIRD_PALETTES[this.s.birdPalette]?.colors ?? BIRD_PALETTES[0].colors);
    this.world.scene.add(this.shadow);
    this.applyQuality();
    this.world.photosafe = this.s.photosafe;
    this.world.reducedMotion = this.s.reducedMotion;
    this.edge.onVoice((v) => this.onSpeech(v.text, true, v.cmd));
    this.listener.onWord = (w) => this.onSpeech(w, false);
    this.listener.onFinal = (t) => this.onSpeech(t, true);
    this.listener.onState = () => { if (this.screen === "menu" || this.screen === "settings") this.show(this.screen); };
    this.edge.onStatus((up) => { this.edgeUp = up; this.engine.refresh(); if (!up && this.source === this.edge) this.fallbackToBrowser(); });
    addEventListener("keydown", (e) => {
      if (e.code === "KeyE" && (e.target as HTMLElement)?.tagName !== "INPUT" && this.screen !== "discovery") this.engine.toggle();
      if (e.code === "KeyC" && e.shiftKey) this.toggleCaptions();
    });
    const unlock = () => this.audio.unlock();
    addEventListener("pointerdown", unlock); addEventListener("keydown", unlock);
    this.boot();
    requestAnimationFrame((t) => this.frame(t));
  }

  private async boot() {
    // Probe the local Edge Engine (Intel path) and the API in parallel; neither is required to play.
    const [edge] = await Promise.all([EdgeEngineSource.probe(this.s.engineUrl), this.api.health()]);
    this.edgeUp = edge;
    if (edge) this.edge.start().then(() => { this.edgeUp = true; this.engine.refresh(); }).catch(() => { this.edgeUp = false; });
    const handle = this.api.player?.handle ?? `Kite-${Math.floor(1000 + Math.random() * 9000)}`;
    this.api.ensurePlayer(handle).then(async (p) => {
      if (!p) return;
      const prof = await this.api.loadProfile();
      if (prof?.calibration && !this.s.mapping) { this.s.mapping = prof.calibration; saveSettings(this.s); }
    });
    this.show("menu");
    this.setupMenuInputs();
    // Warm up the face AI in the background (no camera) so "Start camera" is near-instant later.
    if (!(this.s.preferEdge && this.edgeUp)) setTimeout(() => { preloadFaceModel().catch(() => {}); }, 1200);
  }

  // ---------------------------------------------------------------- screens
  show(name: ScreenName, ...args: unknown[]) {
    const root = $("#screen");
    if (this.screen === "discovery" && name !== "discovery") this.liveSignalsCb = null;
    this.screen = name;
    root.className = "screen active";
    root.innerHTML = "";
    this.hud.show(name === "playing");
    if (name !== "playing") {
      const el = (Screens as any)[name]?.(this, ...args) as HTMLElement | undefined;
      if (el) root.append(el);
      if (name === "menu" || name === "levels") this.world.setTheme(name === "levels" ? (LEVELS[this.levelIdx].theme) : "menu");
    } else root.className = "screen";
    this.scanner.enabled = this.scanMenusWanted();
    this.scanner.periodMs = this.s.scanMs;
    this.scanner.reset();
    const first = root.querySelector<HTMLElement>("h1, h2, .title");
    if (first) { first.setAttribute("tabindex", "-1"); first.focus({ preventScroll: true }); }
  }

  scanMenusWanted() {
    return this.s.scanMenus || this.s.channel === "switch" || this.s.channel === "eyes" || (this.s.channel === "face" && this.s.mapping?.mode === "scan");
  }

  caption(text: string, kind = "") {
    if (!this.s.captions) return;
    const box = $("#captions");
    const d = h("div." + (kind || "info"), {}, text);
    box.append(d);
    while (box.children.length > 3) box.firstElementChild?.remove();
    setTimeout(() => d.remove(), 3200);
  }
  toggleCaptions() { this.s.captions = !this.s.captions; saveSettings(this.s); toast(`Captions ${this.s.captions ? "on" : "off"}`); }

  /** Speak a localized line (also captioned). */
  say(line: Line | Line[], interrupt = true) { return this.narrator.say(line, interrupt); }
  /** Short encouragement, at most every 7 s so the narrator never becomes chatty. */
  private lastCheer = 0;
  cheer(list: Line[], chance = 1) {
    const now = performance.now();
    if (now - this.lastCheer < 7000 || Math.random() > chance) return;
    this.lastCheer = now;
    this.narrator.say(pick(list), false);
  }
  unlockSticker(id: string) { const st = unlock(loadProgress(), id); if (st) this.celebrate([st]); }
  celebrate(stickers: Sticker[]) {
    stickers.forEach((st, i) => setTimeout(() => {
      const tx = STICKER_TEXT[st.id];
      toast(`${tr(T.newSticker, this.s.lang)} ${tx ? tr(tx.name, this.s.lang) : st.name}`, "good", 5000);
      this.say(tx ? [T.newSticker, tx.name] : [T.newSticker], false);
    }, 2200 + i * 2500));
  }

  applyAudioSettings() {
    this.audio.setVolume(this.s.volume); this.audio.setMusic(this.s.music);
    this.narrator.lang = this.s.lang; this.narrator.preferred = this.s.voiceName; this.narrator.rate = this.s.voiceRate;
    this.narrator.volume = Math.min(1, this.s.volume * 1.15); this.audio.lang = this.s.lang;
    this.narrator.enabled = this.s.narration || this.s.audioFirst;
    this.beacons.enabled = this.s.beacons || this.s.audioFirst;
  }

  /** Graphics quality: Auto picks "low" on integrated Intel UHD/HD graphics, then adapts to the frame rate. */
  applyQuality() {
    const q = this.s.graphics === "auto" ? (this.world.isIntegratedIntel ? "low" : "high") : this.s.graphics;
    this.world.setQuality(q);
    this.world.glow = this.s.glow && q === "high";
  }

  saveSettings() {
    saveSettings(this.s);
    applyA11yClasses(this.s);
    this.applyAudioSettings();
    this.applyQuality(); this.world.photosafe = this.s.photosafe; this.world.reducedMotion = this.s.reducedMotion;
    this.scan.periodMs = this.s.scanMs;
    if (this.face?.runtime) this.face.runtime.holdMs = this.s.blinkMs;
    this.api.saveProfile({ channel: this.dbChannel(), calibration: this.s.mapping, a11y: this.a11yProfile() });
  }

  a11yProfile() {
    const s = this.s;
    return { speed: s.speed, contrast: s.contrast, captions: s.captions, reduced_motion: s.reducedMotion, blink_ms: s.blinkMs, assist: s.assist, audio_first: s.audioFirst, photosafe: s.photosafe, text_scale: s.textScale };
  }
  dbChannel(): string { return this.s.channel; }

  // ---------------------------------------------------------------- perception
  /** Start face perception: Edge Engine (OpenVINO on Intel NPU) if running, else browser MediaPipe. */
  async ensureSource(): Promise<SignalSource> {
    if (this.source) return this.source;
    if (this.s.preferEdge && (this.edgeUp || (await EdgeEngineSource.probe(this.s.engineUrl)))) {
      try {
        if (!this.edge.connected) await this.edge.start();
        this.edgeUp = true;
        this.source = this.edge;
        toast("Using the PANKH Edge Engine (OpenVINO) for face perception", "good");
      } catch { /* fall through */ }
    }
    if (!this.source) {
      const mp = new MediaPipeFaceSource();
      await mp.start(); // throws if camera denied
      this.source = mp;
    }
    this.bindFace(this.source);
    this.engine.refresh();
    return this.source;
  }

  private bindFace(src: SignalSource) {
    const prevMapping = this.face?.runtime?.mapping ?? this.s.mapping;
    this.face = new FaceChannel(src, null);
    if (prevMapping) this.face.setMapping(prevMapping);
    this.face.onLost = (lost) => this.onFaceLost(lost);
    src.onFrame((f) => {
      this.face!.frame(f);
      this.liveSignalsCb?.(f);
      // Natural blink counting for metrics (both eyes > 0.5).
      const b = ((f.signals.blinkL ?? 0) + (f.signals.blinkR ?? 0)) / 2 > 0.5;
      if (b && !this.blinkState) { this.blinkCount++; if (this.game) this.fatigue.blink(this.game.stats.timeMs); }
      this.blinkState = b;
    });
  }

  private async fallbackToBrowser() {
    if (this.source !== this.edge) return;
    toast("Edge Engine disconnected — switching to in-browser AI", "warn");
    this.source = undefined;
    try { await this.ensureSource(); if (this.inputsFor) this.configureInputs(this.inputsFor, true); } catch { toast("Camera unavailable — use keyboard or switch", "warn"); }
  }

  async switchSource(to: "edge" | "browser") {
    const old = this.source;
    if (to === "edge") {
      await this.edge.start(); this.edgeUp = true;
      if (old && old !== this.edge) old.stop();
      this.source = this.edge;
    } else {
      if (old === this.edge) { /* keep ws for voice/bench */ }
      const mp = new MediaPipeFaceSource(); await mp.start();
      this.source = mp;
    }
    this.bindFace(this.source);
    if (this.inputsFor) this.configureInputs(this.inputsFor, true);
    this.engine.refresh();
  }

  setMapping(m: ControlMapping | null) {
    this.s.mapping = m;
    this.face?.setMapping(m);
    if (this.face?.runtime) this.face.runtime.holdMs = this.s.blinkMs;
    this.saveSettings();
  }

  // ---------------------------------------------------------------- inputs
  controlModeFor(ch: Channel): ControlMode {
    switch (ch) {
      case "face": return this.s.mapping?.mode && this.s.mapping.mode !== "none" ? this.s.mapping.mode : "full3d";
      case "eyes": case "switch": return "scan";
      case "voice": return "lanes2d";
      default: return "full3d";
    }
  }

  /** Wire the Intent Bus for a channel. Keyboard & gamepad stay available for helpers in single player. */
  configureInputs(ch: Channel, keepFace = false) {
    this.bus.stopAll();
    this.bus.coop = ch === "coop";
    this.inputsFor = ch;
    if (!keepFace) { /* face provider is recreated below if needed */ }
    if (ch === "coop") {
      const p1Face = !!(this.face && this.s.mapping);
      if (p1Face && this.face) { this.face.player = 1; this.bus.add(this.face); }
      else this.bus.add(new KeyboardProvider(1, ["KeyA", "KeyD"], "keys-p1"));
      const p2 = this.s.coopP2;
      if (p2 === "keys") this.bus.add(new KeyboardProvider(2, ["ArrowUp", "ArrowDown", "Space", "KeyP", "Escape"], "keys-p2"));
      else if (p2 === "gamepad") this.bus.add(new GamepadProvider(2));
      else if (p2 === "switch") this.bus.add(new SwitchProvider(2));
      else { this.voice = new VoiceProvider(2, false, LANG_BCP47[this.s.lang]); this.bus.add(this.voice); }
    } else {
      this.bus.add(new KeyboardProvider(1));
      this.bus.add(new GamepadProvider(1));
      if (ch === "switch") this.bus.add(new SwitchProvider(1));
      if ((ch === "face" || ch === "head" || ch === "eyes") && this.face) { this.face.player = 1; this.bus.add(this.face); }
      if (ch === "voice" || this.s.voiceControl) { this.voice = new VoiceProvider(1, false, LANG_BCP47[this.s.lang]); this.bus.add(this.voice); }
    }
    this.bus.providers.forEach((p) => p.start());
    if (ch === "voice" || this.s.voiceControl || (ch === "coop" && this.s.coopP2 === "voice")) this.listener.start(LANG_BCP47[this.s.lang]);
  }

  /** Menus are driven by the player's own channel too (face moves the highlight, their action selects). */
  async setupMenuInputs() {
    const ch = this.s.channel;
    this.configureInputs(ch);
    const usesFace = (ch === "face" || ch === "head" || ch === "eyes") && !!this.s.mapping;
    if (!usesFace || this.face) return;
    try {
      const perm = await (navigator.permissions as any)?.query({ name: "camera" });
      if (perm?.state !== "granted") return;          // never pop a camera prompt by surprise
      await this.ensureSource();
      this.configureInputs(ch);
      toast("Face controls are on — turn your head to move between buttons, use your action to choose", "info", 5000);
    } catch { /* camera unavailable: keys / switch still work */ }
  }

  setVoiceControl(on: boolean) {
    this.s.voiceControl = on; this.saveSettings();
    if (on) {
      if (!SpeechListener.supported() && !this.edgeUp) { toast("Voice control needs Chrome or Edge (or the Edge Engine with --voice)", "warn", 6000); this.s.voiceControl = false; this.saveSettings(); return; }
      this.configureInputs(this.s.channel);
      this.say(T.voiceOn);
    } else { this.listener.stop(); this.configureInputs(this.s.channel); this.say(T.voiceOff); }
  }

  /** A short spoken hint, at most once per 20 s for each kind (never nags). */
  coach(key: keyof typeof T, gapMs = 20000) {
    const now = performance.now();
    if (now - (this.coachLast[key] ?? -1e9) < gapMs) return;
    this.coachLast[key] = now;
    this.caption(tr(T[key], this.s.lang), "warn");
    this.narrator.say(T[key], false);
  }

  /** Every spoken phrase is routed here: game commands while flying, navigation everywhere else. */
  private onSpeech(text: string, final: boolean, preMatched?: string) {
    const flying = this.screen === "playing" && this.game && !this.game.paused;
    if (flying) {
      if (!final) { if (matchCommand(text)) this.voice?.hear(text); return; }
      if (preMatched) { this.voice?.hear(text, preMatched); return; }
      this.caption(`Heard “${text}”`, "say");
      if (!matchCommand(text)) this.coach("notUnderstood", 8000);
      return;
    }
    if (!final) return;
    this.caption(`Heard “${text}”`, "say");
    const paused = this.screen === "playing" && this.game?.paused;
    if (paused && /\b(go|resume|play|continue|start)\b/i.test(text)) { this.togglePause(false); return; }
    const items = this.scanner.items();
    const res = interpret(text, items.map(buttonLabel));
    if (res.kind === "click") { items.find((el) => buttonLabel(el) === res.label)?.click(); this.scanner.reset(); }
    else if (res.kind === "move") this.scanner.nudge(res.dir, performance.now() + 1000);
    else if (res.kind === "select") { if (!document.querySelector(".scan-focus")) this.scanner.nudge(1, performance.now() + 1000); else this.scanner.activate(); }
    else if (res.kind === "back") { const b = items.find((el) => buttonLabel(el) === "back"); if (b) b.click(); else if (this.screen === "playing") this.quitToMenu(); else this.show("menu"); }
    else this.coach("navHelp", 8000);
  }

  // ---------------------------------------------------------------- game lifecycle
  async startLevel(idx: number, mode: GameMode = this.mode) {
    this.levelIdx = idx; this.mode = mode;
    const level = LEVELS[idx];
    let ch = this.s.channel;
    const needsFace = ch === "face" || ch === "head" || ch === "eyes" || (ch === "coop" && !!this.s.mapping);
    if (needsFace && !this.face) {
      toast("Starting camera…", "info", 1500);
      try { await this.ensureSource(); }
      catch {
        toast("Camera unavailable — switching to keyboard / one switch for now", "warn", 5000);
        if (ch !== "coop") { ch = this.s.mapping?.mode === "scan" || ch === "eyes" ? "switch" : "keys"; this.s.channel = ch; this.saveSettings(); }
      }
    }
    this.configureInputs(ch, true);
    const control = this.controlModeFor(ch);
    this.clearGame();
    this.pinnedFor = 0; this.lastBoostMs = 0;
    this.game = new Game(level, { mode, control, speedScale: this.s.speed, assist: this.s.assist, ddaLocked: this.s.ddaLocked, coop: ch === "coop" });
    this.fatigue = new FatigueMonitor();
    this.scan = new ScanController(3, this.s.scanMs);
    this.world.setTheme(level.theme);
    this.lanes.group.visible = this.game.lanesMode;
    this.gate = makeGate(-level.length - 3);
    this.world.scene.add(this.gate);
    this.charkhi.line.visible = ch === "coop";
    this.audio.unlock();
    this.audio.startAmbient(level.theme === "monsoon");
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.show("playing");
    this.hud.build();
    const engineName = this.source ? (this.source === this.edge ? (this.edge.stats().device || "EDGE") : "browser") : "none";
    this.session = this.api.startSession({ level: level.id, mode, channel: this.dbChannel(), engine: engineName.slice(0, 12) });
    this.metricBuf = []; this.lastMetric = 0; this.lastFlush = 0; this.blinkCount = 0;
    const lt = LEVEL_TEXT[level.id];
    const how = control === "scan" ? [T.howScan] : ch === "voice" ? [T.howVoice] : [];
    this.say([lt.name, lt.sub, ...how]);
  }

  clearGame() {
    if (this.gate) { this.world.scene.remove(this.gate); this.gate = undefined; }
    this.world.bank = 0; this.world.fovKick = 0;
    this.views.forEach((v) => this.world.scene.remove(v));
    this.views.clear();
    this.flock.clear();
    this.game = undefined;
  }

  togglePause(force?: boolean, reason = "") {
    const g = this.game; if (!g || g.state !== "playing") return;
    g.paused = force ?? !g.paused;
    this.pausedByFace = g.paused && reason === "face";
    this.hud.setPaused(g.paused, reason);
    if (g.paused) this.say(reason === "face" ? T.faceLost : T.pause);
    else this.say(T.resume);
  }

  private onFaceLost(lost: boolean) {
    this.hud.faceLost(lost);
    if (this.game) this.fatigue.faceLost(this.game.stats.timeMs);
    const usingFace = this.inputsFor === "face" || this.inputsFor === "head" || this.inputsFor === "eyes" || (this.inputsFor === "coop" && !!this.s.mapping);
    if (this.screen !== "playing" || !usingFace) return;
    if (lost && !this.game?.paused) this.togglePause(true, "face");
    else if (!lost && this.pausedByFace) setTimeout(() => { if (this.pausedByFace) this.togglePause(false); }, 1200);
  }

  quitToMenu() {
    if (this.game && this.session && this.game.state === "playing") this.endSession(false);
    this.audio.stopAmbient();
    this.clearGame();
    this.lanes.group.visible = false; this.charkhi.line.visible = false;
    this.show("menu");
  }

  private endSession(completed: boolean) {
    const g = this.game; if (!g || !this.session) return;
    this.flushMetrics(true);
    const lat = this.source?.stats();
    this.api.endSession(this.session, { score: g.stats.score, stars: g.stars(), completed, avg_latency_ms: lat ? Math.round(lat.latP50 * 10) / 10 : 0 });
    this.session = undefined;
  }

  // ---------------------------------------------------------------- frame loop
  private frame(t: number) {
    requestAnimationFrame((tt) => this.frame(tt));
    const now = performance.now();
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.trackFps(dt);
    if (this.screen === "playing" && this.game) this.playFrame(dt, now);
    else this.menuFrame(dt, now);
    this.particles.update(dt);
    this.world.render();
  }

  private trackFps(dt: number) {
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc >= 0.5) {
      this.fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0;
      // Keep it smooth on modest laptops: first drop the glow, then render fewer pixels.
      if (this.fps < 42 && this.s.graphics !== "high" && (this.world.glow || this.world.quality === "high")) {
        this.lowFpsFor += 0.5;
        if (this.lowFpsFor > 3) {
          this.lowFpsFor = 0;
          if (this.world.glow) this.world.glow = false; else this.world.setQuality("low");
          toast("Graphics lightened to keep the game smooth", "info");
        }
      } else this.lowFpsFor = 0;
    }
  }

  private menuFrame(dt: number, now: number) {
    const b = this.menuBird;
    b.z -= dt * 6;
    let tx = Math.sin(now / 1800) * 2.2, ty = 1.4 + Math.sin(now / 1300) * 0.7;
    // During discovery, the bird mirrors your head so you can see the camera is working.
    const sig = this.face?.last?.signals;
    if (this.screen === "discovery" && sig && this.face?.last?.face) { tx = -(sig.headYaw ?? 0) / 6; ty = 1.4 + (sig.headPitch ?? 0) / 8; }
    const px = b.x, py = b.y;
    b.x += (tx - b.x) * Math.min(1, dt * 3); b.y += (ty - b.y) * Math.min(1, dt * 3);
    this.bird.update(dt, b.x, b.y, b.z, -(b.x - px) / dt * 0.08, (b.y - py) / dt * 0.06, false, false);
    this.placeShadow(b.x, b.y, b.z);
    this.world.update(dt, b.x, b.y, b.z, 6);
    // Menu input: any channel can drive menus (scanning + activation).
    if (this.screen !== "discovery" && this.screen !== "calib" && this.screen !== "loading") {
      const i = this.bus.read(now);
      this.scanner.tick(now);
      if (i.action || i.pause) this.scanner.activate();
      if (i.abs && Math.abs(i.steer[0]) > 0.7) this.scanner.nudge(Math.sign(i.steer[0]), now);
    }
    this.engine.tick(now);
  }

  private playFrame(dt: number, now: number) {
    const g = this.game!;
    const intent: ReadIntent & { absY?: boolean } = this.bus.read(now);
    if (intent.pause) this.togglePause();
    if (g.paused) { this.scanner.tick(now); if (intent.action) { this.scanner.activate(); intent.action = false; } }
    let lane: number | undefined;
    if (!g.paused && g.opt.control === "scan") {
      if (this.scan.tick(now)) this.audio.tick();
      if (intent.action) { lane = this.scan.press(now); intent.action = false; }
      if (intent.lane !== undefined) lane = intent.lane;
    }
    if (!g.paused) g.update(dt, { steer: intent.steer, abs: intent.abs, absY: intent.absY, action: intent.action, lane });
    for (const ev of g.drainEvents()) this.onEvent(ev);

    // Sync visuals.
    const B = g.bird;
    this.bird.update(g.paused ? 0 : dt, B.x, B.y, B.z, B.roll, B.pitch, g.boostT > 0, g.invuln > 0);
    this.flock.update(dt, B.x, B.y, B.z);
    const storm = g.level.theme === "monsoon";
    for (const e of g.entities) {
      let v = this.views.get(e.id);
      if (!v && !e.done) { v = makeEntityMesh(e, storm, this.s.contrast); this.views.set(e.id, v); this.world.scene.add(v); }
      if (v) {
        if (e.done && e.kind !== "gust" && e.kind !== "string") { this.world.scene.remove(v); this.views.delete(e.id); }
        else animateEntity(v, e, now / 1000);
      }
    }
    const live = new Set(g.entities.map((e) => e.id));
    for (const [id, v] of this.views) if (!live.has(id)) { this.world.scene.remove(v); this.views.delete(id); }
    this.lanes.update(B.z, g.opt.control === "scan" ? this.scan.index : -1, g.lane, this.scan.progress(now), now / 1000);
    this.placeShadow(B.x, B.y, B.z);
    this.world.bank += (B.roll * 0.22 - this.world.bank) * Math.min(1, dt * 3);
    this.world.fovKick += ((g.boostT > 0 ? 1 : 0) - this.world.fovKick) * Math.min(1, dt * 3);
    if (this.gate) { const p = this.gate.userData.portal as THREE.Mesh; (p.material as THREE.MeshBasicMaterial).opacity = 0.1 + 0.08 * Math.sin(now / 300); }
    this.world.update(dt, B.x, B.y, B.z, g.speed);
    if (this.charkhi.line.visible) this.charkhi.update(new THREE.Vector3(B.x, B.y, B.z), this.world.camera, now / 1000);

    // Spatial audio beacon → next collectible (and danger cue for clouds right ahead).
    if (this.beacons.enabled && !g.paused) {
      const ahead = g.entities.filter((e) => !e.done && e.z < B.z - 1 && e.z > B.z - 40);
      const tgt = ahead.filter((e) => e.kind === "diya" || e.kind === "ring" || e.kind === "cage").sort((a, b) => b.z - a.z)[0];
      const danger = ahead.filter((e) => e.kind === "cloud" && e.z > B.z - 12 && Math.hypot(e.x - B.x, e.y - B.y) < 2.2)[0];
      const t = danger ?? tgt;
      if (t) this.beacons.update({ dx: t.x - B.x, dy: t.y - B.y, dz: t.z - B.z, kind: danger ? "danger" : "good" }, now / 1000);
    }

    this.hud.update(now, intent);
    // Coaching: tell the player kindly what to change when a movement isn't working.
    const faceCh = this.inputsFor === "face" || this.inputsFor === "head";
    if (faceCh && !g.paused && g.opt.control !== "scan") {
      this.pinnedFor = intent.abs && Math.abs(intent.steer[0]) > 0.95 ? this.pinnedFor + dt : 0;
      if (this.pinnedFor > 5) { this.pinnedFor = 0; this.coach("centreHead"); }
      if (g.boostT > 0) this.lastBoostMs = g.stats.timeMs;
      if (this.face?.runtime?.mapping.action && g.stats.timeMs - this.lastBoostMs > 45000) { this.lastBoostMs = g.stats.timeMs; this.coach("holdBoost", 60000); }
    }
    this.engine.tick(now);
    if (!g.paused) this.logMetrics(now);

    if (g.state !== "playing" && this.finishing !== g) {
      this.finishing = g;
      const done = g.state === "complete";
      this.endSession(done);
      this.audio.stopAmbient();
      const stars = g.stars();
      if (done) Screens.saveBest(g.level.id, stars, g.stats.score);
      this.celebrate(recordRun(loadProgress(), { levelId: g.level.id, completed: done, stars, diyas: g.stats.diyas, freed: g.stats.freed, hits: g.stats.hits, maxCombo: g.stats.maxCombo, mode: g.opt.mode, coop: g.opt.coop, timeMs: g.stats.timeMs }, LEVELS.length));
      setTimeout(() => { if (this.game === g) this.show("results"); }, done ? 900 : 1200);
    }
  }

  private placeShadow(x: number, y: number, z: number) {
    this.shadow.position.set(x, -8.9, z);
    const s = Math.max(0.4, 1.6 - (y + 9) * 0.08);
    this.shadow.scale.setScalar(s);
  }

  private onEvent(ev: GameEvent) {
    const g = this.game!;
    const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    switch (ev.type) {
      case "collect":
        this.audio.collect(ev.combo); this.particles.burst(p(ev.e.x, ev.e.y, ev.e.z), 0xffc04a, 26, 4);
        if (ev.combo === 5 || ev.combo % 10 === 0) this.cheer(CHEERS);
        break;
      case "ring": this.audio.ring(ev.boosted); this.particles.burst(p(ev.e.x, ev.e.y, ev.e.z), 0x5ce1e6, 40, 6); if (ev.boosted) this.cheer(CHEERS, 0.5); break;
      case "free":
        this.audio.free(); this.flock.add(p(ev.e.x, ev.e.y, ev.e.z)); this.particles.burst(p(ev.e.x, ev.e.y, ev.e.z), 0xffd166, 50, 5);
        toast(`Bird freed! Your flock: ${ev.flock}`, "good", 1800);
        this.lastCheer = performance.now(); this.say(T.freed, false);
        break;
      case "hit":
        if (ev.e.kind === "string") this.audio.stringHit(); else this.audio.hit();
        this.particles.burst(p(g.bird.x, g.bird.y, g.bird.z), 0xd6336c, 30, 5);
        this.world.shake = this.s.reducedMotion ? 0 : 0.35;
        if (!g.noFail && ev.feathers > 0) this.caption(`${ev.feathers} feather${ev.feathers === 1 ? "" : "s"} left`, "bad");
        this.cheer(COMFORT, 0.4);
        break;
      case "boost": this.audio.boost(); break;
      case "gust": this.audio.gust(ev.dir); break;
      case "lightning": this.world.lightning(); this.audio.thunder(); break;
      case "tutorial": { const line = TUTORIAL_TEXT[ev.text]; this.hud.tutorial(line ? tr(line, this.s.lang) : ev.text); this.lastCheer = performance.now(); if (line) this.say(line, false); break; }
      case "lane": break;
      case "complete": this.audio.gate(); this.particles.burst(p(g.bird.x, g.bird.y + 1, g.bird.z - 3), 0xffd166, 120, 9); this.say(completeLine(g.stars())); break;
      case "fail": this.audio.fail(); this.say(T.fail); break;
      default: break;
    }
  }

  // ---------------------------------------------------------------- metrics & rest suggestions
  private logMetrics(now: number) {
    const g = this.game!;
    const t = g.stats.timeMs;
    if (t - this.lastMetric < 1000) return;
    this.lastMetric = t;
    const rom = this.face?.runtime?.rom() ?? {};
    const rts = g.stats.reactionMs.slice(-5);
    const reaction = rts.length ? rts.reduce((a, b) => a + b, 0) / rts.length : null;
    if (rom.x) this.fatigue.romSample(rom.x, t);
    if (reaction) this.fatigue.reaction(reaction, t);
    if (this.face?.lastOut?.actionHeld) this.fatigue.actionPeak(this.face.lastOut.actionLevel, t);
    const blinkRate = t > 0 ? (this.blinkCount / (t / 60000)) : null;
    this.metricBuf.push({
      t_ms: Math.round(t), rom_yaw: rom.x ?? null, rom_pitch: rom.y ?? null, reaction_ms: reaction,
      blink_rate: this.face?.last ? Math.round((blinkRate ?? 0) * 10) / 10 : null,
      difficulty: Math.round(g.dda.d * 1000) / 1000, fatigue: Math.round(this.fatigue.index * 100) / 100,
    });
    if ((this.s.restSuggestions || this.fatigue.simulated) && this.fatigue.evaluate(t)) {
      g.slowFactor = 0.85;
      this.hud.rest();
      this.say(T.rest);
      this.fatigue.simulated = false;
    }
    if (now - this.lastFlush > 10000) this.flushMetrics();
  }

  private flushMetrics(force = false) {
    this.lastFlush = performance.now();
    if (!this.session || (!force && !this.metricBuf.length)) return;
    this.api.metrics(this.session, this.metricBuf.splice(0));
  }

  engineStats(): EngineStats | null { return this.source?.stats() ?? (this.edgeUp ? this.edge.stats() : null); }
}

const app = new App();
(window as any).pankh = app; // handy for demos & debugging
