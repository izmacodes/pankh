/**
 * PANKH — "the game that learns your body".
 * App orchestrator: input channels → Intent Bus → gameplay; perception (browser MediaPipe or the
 * OpenVINO Edge Engine) → Ability Discovery / mapping; adaptation (DDA, calibration, rest
 * suggestions); audio/captions; metrics → API (offline-queued).
 */
import "@fontsource-variable/nunito";
import "./ui/styles.css";
import * as THREE from "three";
import { World } from "./core/scene";
import { GhostView, MenuFriends, BirdView, CharkhiString, FlockView, EscortKites, LaneMarkers, Particles, animateEntity, makeEntityMesh, makeBlobShadow, makeGate } from "./core/views";
import { Game, type GameMode, type GameEvent } from "./core/game";
import { LEVELS } from "./core/levels";
import { AudioEngine, Narrator, SpatialBeacons } from "./audio/audio";
import { IntentBus, type ReadIntent } from "./input/intentBus";
import { KeyboardProvider } from "./input/providers/keyboard";
import { GamepadProvider } from "./input/providers/gamepad";
import { SwitchProvider, isSwitchKey } from "./input/providers/switchScan";
import { MediaPipeFaceSource, preloadFaceModel } from "./input/providers/mediapipeFace";
import { EdgeEngineSource } from "./input/providers/edgeEngine";
import { FaceChannel } from "./input/providers/faceChannel";
import { VoiceProvider } from "./input/providers/voice";
import { SpeechListener } from "./input/speechListener";
import { matchCommand } from "./input/voiceCommands";
import { WAKE_PHRASES, GLOBALS, afterWakeWord, clean, grammarFor, keyword, matchSpoken, soundsLikeNarrator, spokenNumber } from "./input/commandMatcher";
import { buttonNames, buttonTitle } from "./ui/voiceNav";
import { newMatch, type Match } from "./data/match";
import { controlsSummary } from "./ui/common";
import { MenuBar, NumberBadges } from "./ui/menuBar";
import { FlightHistory, summarise, thin, type FlightRecord } from "./data/history";
import { activePlayer, setActive } from "./data/profiles";
import type { SignalSource, EngineStats } from "./input/providers/signalSource";
import type { ControlMapping, ControlMode } from "./adapt/abilityDiscovery";
import { ScanController } from "./adapt/scanning";
import { FatigueMonitor } from "./adapt/fatigue";
import { ApiClient, type MetricRow } from "./api/client";
import { loadSettings, saveSettings, applyA11yClasses, type Settings, type Channel } from "./ui/settings";
import { HeadStepper, MenuScanner } from "./ui/menuScanner";
import { $, h, toast } from "./ui/dom";
import * as Screens from "./ui/screens";
import { EnginePanel } from "./ui/enginePanel";
import { Hud } from "./ui/hud";
import { GHOST_COLORS, GhostRecorder, type Ghost } from "./core/ghost";
import { dailyFor, recordDaily } from "./data/daily";
import { T, CHEERS, COMFORT, LEVEL_TEXT, GOAL_TEXT, MOMENT_TEXT, TUTORIAL_TEXT, STICKER_TEXT, completeLine, tr, pick, LANG_BCP47, type Line } from "./i18n";
import { BIRD_PALETTES, loadBest, loadGhost, loadProgress, paletteLocked, recordRun, recordTry, saveBest, saveGhost, saveProgress, type Sticker, unlock } from "./ui/progress";

export type ScreenName = "loading" | "menu" | "discovery" | "controls" | "manual" | "calib" | "levels" | "coop" | "playing" | "results" | "settings" | "leaderboard" | "report" | "about" | "bodies" | "stickers" | "mybird" | "play" | "mycontrols" | "progress" | "system" | "players" | "practice" | "finetune" | "match" | "turn" | "compare";

/** Where "Back" goes. Also gives the slide direction between screens. */
export const PARENT: Partial<Record<ScreenName, ScreenName>> = {
  play: "menu", mycontrols: "menu", progress: "menu", system: "menu", players: "menu", levels: "play", coop: "play", mybird: "play", match: "play", turn: "match", compare: "play",
  discovery: "mycontrols", manual: "mycontrols", controls: "mycontrols", practice: "mycontrols", finetune: "mycontrols", calib: "manual",
  report: "progress", leaderboard: "progress", stickers: "progress", bodies: "progress", settings: "system", about: "system",
};
const depth = (n: ScreenName): number => (PARENT[n] ? 1 + depth(PARENT[n]!) : 0);
const FACE: (Channel | null)[] = ["face", "head", "eyes"];

export class App {
  canvas = $("#gl") as HTMLCanvasElement;
  world = new World(this.canvas);
  bird = new BirdView(this.world.scene);
  flock = new FlockView(this.world.scene);
  private ghostView = new GhostView(this.world.scene);
  particles = new Particles(this.world.scene);
  lanes = new LaneMarkers(this.world.scene);
  charkhi = new CharkhiString(this.world.scene);
  escort = new EscortKites(this.world.scene);
  shadow = makeBlobShadow();
  gate?: THREE.Group;
  audio = new AudioEngine();
  beacons = new SpatialBeacons(this.audio);
  narrator = new Narrator();
  s: Settings = loadSettings();
  api = new ApiClient(new FlightHistory());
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
  /** Two-player co-op is a way to start a flight; it never replaces the player's own channel. */
  coopOn = false;
  /** Channel used for this flight only (for example keyboard while the camera is unavailable). */
  private fallback: Channel | null = null;
  lastFlight?: FlightRecord;
  private startedAt = 0;
  private saved = true;
  restPrompts = 0;
  practising = false;
  practiceCb: ((i: ReadIntent, now: number) => void) | null = null;
  stepper = new HeadStepper();
  bar: MenuBar;
  numbers = new NumberBadges();
  private keyWas: [number, number] = [0, 0];
  private asked: HTMLElement[] = [];
  private awakeUntil = 0;
  private lastGrammar = 0;
  private learning = false;
  private opening?: Promise<SignalSource>;
  private sourceRun = 0;
  private acted: string[] = [];
  private unmute = 0;
  /** A Challenge with several players on this device, taking turns on the same sky. */
  match?: Match;
  /** Set while a player sets up their controls from the Challenge lobby: where "done" leads. */
  forMatch = false;
  /** Who opened the Challenge lobby, while somebody else's controls are being set up. */
  lobbyHost = "";
  private pauseSwitch = false;
  private menuTheme = "";
  /** Simulation steps per frame: 1 in the game, more in automated tests. */
  simSteps = 1;
  private metricBuf: MetricRow[] = [];
  private lastMetric = 0;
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
    const engine = new URLSearchParams(location.search).get("engine");      // set by PANKH.exe from pankh-config.json
    if (engine && /^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}$/.test(engine)) this.s.engineUrl = engine;
    this.edge = new EdgeEngineSource(this.s.engineUrl);
    this.engine = new EnginePanel(this);
    this.bar = new MenuBar(this);
    applyA11yClasses(this.s);
    this.applyAudioSettings();
    this.audio.onCaption = (t, k) => this.caption(t, k);
    this.narrator.onSpeak = (t) => this.caption(t, "say");
    this.narrator.onBusy = (busy) => {
      this.audio.duck(busy);
      // The microphone is closed while the game speaks and for 300 ms after, so it never hears itself.
      clearTimeout(this.unmute);
      if (busy) this.listener.setMuted(true); else this.unmute = window.setTimeout(() => this.listener.setMuted(false), 300);
    };
    this.listener.onMute = (on) => this.edge.setMuted(on);
    this.bird.setPalette(this.world.scene, BIRD_PALETTES[this.s.birdPalette]?.colors ?? BIRD_PALETTES[0].colors);
    this.world.scene.add(this.shadow);
    this.applyQuality();
    this.world.photosafe = this.s.photosafe;
    this.world.reducedMotion = this.s.reducedMotion;
    this.edge.onVoice((v) => this.listener.fromEdge(v.text, v.conf));
    this.listener.onWord = (w) => this.onSpokenWord(w);
    this.listener.onFinal = (t, c) => this.onSpeech(t, true, c);
    this.listener.onState = () => this.bar.refresh();
    this.api.onSync = () => { if (this.screen === "report") this.show("report"); };
    this.edge.onStatus((up) => { this.edgeUp = up; this.engine.refresh(); if (!up && this.source === this.edge) this.fallbackToBrowser(); if (!up && this.listener.engine === "edge") { this.listener.stop(); this.startListening(); } });
    addEventListener("keydown", (e) => this.onKey(e));
    addEventListener("keyup", (e) => { if (this.isTalkKey(e) && this.s.voiceMode === "ptt") this.listener.setOpen(false); });
    addEventListener("blur", () => { if (this.s.voiceMode === "ptt") this.listener.setOpen(false); });
    document.addEventListener("visibilitychange", () => { if (document.hidden && this.screen === "playing" && !this.game?.paused) this.togglePause(true); });
    let px = -1, py = -1;
    addEventListener("pointermove", (e) => { if (px >= 0 && Math.hypot(e.screenX - px, e.screenY - py) < 3) return; const first = px < 0; px = e.screenX; py = e.screenY; if (!first || !this.scanner.enabled) this.scanner.quiet(performance.now()); }, { passive: true });
    addEventListener("pointerdown", (e) => this.onPointerDown(e), { capture: true });
    const unlock = () => this.audio.unlock();
    addEventListener("pointerdown", unlock); addEventListener("keydown", unlock);
    this.boot();
    requestAnimationFrame((t) => this.frame(t));
  }

  private async boot() {
    // Probe the local Edge Engine (Intel path); the menu never waits for the internet.
    this.edgeUp = await EdgeEngineSource.probe(this.s.engineUrl);
    if (this.edgeUp) this.edge.start().then(async () => { this.edgeUp = true; await this.edge.refreshStatus(); this.engine.refresh(); }).catch(() => { this.edgeUp = false; }).finally(() => { if (this.s.voiceControl && !this.listener.active) this.startListening(); });
    this.syncPlayer();
    this.show("menu");
    this.setupMenuInputs(true);
    if (this.s.voiceControl && !this.edgeUp) this.startListening();
    // Warm up the face AI in the background (no camera) so "Start camera" is near-instant later.
    if (!(this.s.preferEdge && this.edgeUp)) setTimeout(() => { preloadFaceModel().catch(() => {}); }, 1200);
  }

  private async syncPlayer() {
    if (!(await this.api.ensurePlayer())) return;
    if (!Object.keys(this.s.mappings).length) {
      const prof = await this.api.loadProfile();
      if (prof?.calibration?.mode && prof.calibration.mode !== "none" && !this.s.mapping) { this.s.mappings.face = prof.calibration; if (this.s.channel === "face") this.s.mapping = prof.calibration; saveSettings(this.s); }
    }
    this.api.sync();
  }

  /** Another person takes over: their own settings, controls, stickers and history. */
  switchPlayer(id: string, keepCamera = false) {
    if (id === activePlayer().id) return;
    saveSettings(this.s); setActive(id);
    this.s = loadSettings();
    if (!keepCamera) this.stopCamera();
    this.coopOn = false;
    applyA11yClasses(this.s); this.applyAudioSettings(); this.applyQuality();
    this.world.photosafe = this.s.photosafe; this.world.reducedMotion = this.s.reducedMotion;
    this.bird.setPalette(this.world.scene, BIRD_PALETTES[this.s.birdPalette]?.colors ?? BIRD_PALETTES[0].colors);
    if (this.s.voiceControl) this.startListening(); else this.listener.stop();
    this.applyVoiceMode();
    this.setupMenuInputs(); this.syncPlayer();
    toast(`Hello, ${activePlayer().name}!`, "good");
  }

  private isTalkKey(e: KeyboardEvent) { return e.code === "KeyV" || (this.s.channel !== "switch" && !!this.s.switchKey && isSwitchKey(this.s.switchKey, e.code)); }
  private onKey(e: KeyboardEvent) {
    if (this.learning) return;
    const typing = ["INPUT", "SELECT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName) && (e.target as HTMLInputElement).type !== "range";
    // Using the keyboard pauses scanning and face navigation; the player's own switch key does not.
    const modifier = ["Shift", "Control", "Alt", "Meta"].includes(e.key);
    if (!modifier && !(this.scanner.enabled && isSwitchKey(this.s.switchKey, e.code) && !typing)) this.scanner.quiet(performance.now());
    if (typing) return;
    const inMenu = this.screen !== "playing" || !!this.game?.paused;
    if (inMenu && e.code.startsWith("Arrow") && !this.practising && this.screen !== "coop" && (e.target as HTMLElement)?.tagName !== "INPUT") this.scanner.nudge(e.code === "ArrowRight" || e.code === "ArrowDown" ? 1 : -1);
    if (e.code === "KeyE" && this.screen !== "discovery") this.engine.toggle();
    if (e.code === "KeyX") this.narrator.stop();
    if (e.code === "KeyC" && e.shiftKey) this.toggleCaptions();
    if (this.isTalkKey(e) && !e.repeat && !e.ctrlKey && !e.metaKey) {
      if (e.code === "KeyV" && (e.shiftKey || this.s.voiceMode !== "ptt" || !this.s.voiceControl)) this.setVoiceControl(this.voiceResting || !this.s.voiceControl);
      else if (this.s.voiceMode === "ptt") { this.audio.unlock(); this.narrator.stop(); clearTimeout(this.unmute); this.listener.setMuted(false); this.listener.setOpen(true); }
    }
    if (e.code === "Escape" && this.screen !== "playing" && !e.repeat) { if (this.engine.open) this.engine.toggle(false); else this.back(); }
  }

  /** While menus are being scanned, a press anywhere is the switch — even if the pointer rests on a button. */
  private onPointerDown(e: PointerEvent) {
    const now = performance.now(), el = e.target as HTMLElement;
    const inMenu = this.screen !== "playing" || !!this.game?.paused;
    const isSwitch = !this.s.switchKey || this.s.switchKey === `mouse:${e.button}`;
    if (!inMenu || this.learning) return;
    if (this.scanner.enabled && !this.scanner.isQuiet(now) && isSwitch && !el.closest?.("#menubar, input")) {
      const sw = this.bus.providers.find((p) => p instanceof SwitchProvider) as SwitchProvider | undefined;
      if (sw) {
        e.preventDefault(); e.stopPropagation();
        const swallow = (c: Event) => { if (c.isTrusted) { c.preventDefault(); c.stopPropagation(); } };
        addEventListener("click", swallow, { capture: true, once: true });
        addEventListener("pointerup", () => setTimeout(() => removeEventListener("click", swallow, { capture: true }), 60), { once: true });
        sw.pressFromMenu();
        return;
      }
    }
    this.scanner.quiet(now);
  }

  /** "Set my switch": the next key, mouse button or gamepad button becomes the switch. */
  learnSwitch() {
    if (this.learning) return;
    this.learning = true;
    toast("Press your switch now (key, mouse button or gamepad button)", "info", 8000);
    const done = (b: string | null) => {
      removeEventListener("keydown", onK, true); removeEventListener("pointerdown", onP, true); clearInterval(poll); clearTimeout(limit);
      setTimeout(() => { this.learning = false; }, 300);
      if (b) { this.s.switchKey = b; this.saveSettings(); toast("Switch saved", "good"); }
      this.setupMenuInputs();
      if (this.screen === "practice") this.show("practice");
    };
    const onK = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); done(e.code === "Escape" ? null : `key:${e.code}`); };
    const onP = (e: PointerEvent) => { e.preventDefault(); e.stopPropagation(); done(`mouse:${e.button}`); };
    const poll = window.setInterval(() => { for (const p of navigator.getGamepads?.() ?? []) { const i = p?.buttons.findIndex((b) => b.pressed) ?? -1; if (i >= 0) return done(`pad:${i}`); } }, 40);
    const limit = window.setTimeout(() => done(null), 8000);
    setTimeout(() => { if (this.learning) { addEventListener("keydown", onK, true); addEventListener("pointerdown", onP, true); } }, 250);
  }

  // ---------------------------------------------------------------- screens
  show(name: ScreenName, ...args: unknown[]) {
    const root = $("#screen");
    if (this.screen === "discovery" || this.screen === "calib") { this.liveSignalsCb = null; if (name !== this.screen) this.narrator.stop(); }
    if (!["coop", "levels", "playing", "results"].includes(name)) this.coopOn = false;
    if (["menu", "play", "match", "levels"].includes(name)) this.daily = false;
    if (["menu", "play", "match"].includes(name)) {
      this.match = undefined; this.forMatch = false;
      const host = this.lobbyHost; this.lobbyHost = "";
      if (host && host !== activePlayer().id) this.switchPlayer(host, true);
    }
    if (this.game && name !== "playing" && name !== "results") this.leaveSky();
    const wasCoopInputs = this.screen === "coop";
    const back = depth(name) < depth(this.screen), same = name === this.screen, y = root.scrollTop;
    this.practiceCb = null; this.practising = false; this.asked = [];
    this.screen = name;
    if (wasCoopInputs && name !== "playing" && name !== "coop") this.setupMenuInputs();
    root.className = "screen active" + (same ? "" : back ? " from-left" : " from-right");
    root.innerHTML = "";
    this.hud.show(name === "playing");
    if (name !== "playing") {
      const el = (Screens as any)[name]?.(this, ...args) as HTMLElement | undefined;
      if (el) root.append(el);
      this.flightBand = root.querySelector(".flight-window"); this.gapAt = 0; if (!same) this.gapNew = true;
      if (same) root.scrollTop = y; else root.scrollTop = 0;
      const theme = name === "levels" ? LEVELS[this.levelIdx].theme : "menu";
      if (name !== "results" && theme !== this.menuTheme) { this.world.setTheme(theme); this.menuTheme = theme; }
    } else root.className = "screen";
    this.paceCamera();
    this.scanner.enabled = this.s.scanMenus;
    this.scanner.periodMs = this.s.scanMs;
    this.scanner.reset(); this.stepper.reset();
    this.bar.refresh();
    const first = root.querySelector<HTMLElement>("h1, h2, .title");
    if (first) { first.setAttribute("tabindex", "-1"); first.focus({ preventScroll: true }); }
  }

  back(to?: ScreenName) {
    if (this.screen === "results") { this.quitToMenu(); return; }
    const p = to ?? PARENT[this.screen];
    if (p) { this.audio.select(); this.show(p); }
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
  say(line: Line | Line[], interrupt = true) {
    // Someone who flies by voice must not lose the microphone to a comment: those become captions.
    if (!interrupt && this.flying && this.voiceDrives) { for (const l of Array.isArray(line) ? line : [line]) this.caption(tr(l, this.s.lang), "say"); return Promise.resolve(); }
    return this.narrator.say(line, interrupt);
  }
  private get voiceDrives() { return this.inputsFor === "voice" || (this.inputsFor === "coop" && this.s.coopP2 === "voice"); }
  /** Short encouragement, at most every 7 s so the narrator never becomes chatty. */
  private lastCheer = 0;
  cheer(list: Line[], chance = 1) {
    const now = performance.now();
    if (now - this.lastCheer < 7000 || Math.random() > chance) return;
    this.lastCheer = now;
    this.say(pick(list), false);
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
    this.bar.refresh();
    this.api.saveProfile({ channel: this.s.channel, calibration: this.s.mapping, a11y: this.a11yProfile() });
  }

  a11yProfile() {
    const s = this.s;
    return { speed: s.speed, contrast: s.contrast, captions: s.captions, reduced_motion: s.reducedMotion, blink_ms: s.blinkMs, assist: s.assist, audio_first: s.audioFirst, photosafe: s.photosafe, text_scale: s.textScale };
  }
  dbChannel(): Channel { return this.coopOn ? "coop" : this.fallback ?? this.s.channel; }
  /** The face controls in use: co-op's kite player uses the discovered ones. */
  private faceMapping(ch: Channel) { return ch === "coop" ? this.s.mappings.face ?? this.s.mappings.head ?? null : this.s.mapping; }

  // ---------------------------------------------------------------- perception
  /** Start face perception: Edge Engine (OpenVINO on Intel NPU) if running, else browser MediaPipe. */
  ensureSource(): Promise<SignalSource> {
    if (this.source) return Promise.resolve(this.source);
    return (this.opening ??= this.openSource(++this.sourceRun).finally(() => { this.opening = undefined; }));   // never two cameras at once
  }
  private async openSource(run: number): Promise<SignalSource> {
    let src: SignalSource | undefined;
    if (this.s.preferEdge && (this.edgeUp || (await EdgeEngineSource.probe(this.s.engineUrl)))) {
      try {
        if (!this.edge.connected) await this.edge.start();
        this.edgeUp = true;
        src = this.edge;
        toast("Using the PANKH Edge Engine (OpenVINO) for face perception", "good");
      } catch { /* fall through */ }
    }
    if (!src) { src = new MediaPipeFaceSource(); await src.start(); }   // throws if the camera is denied
    if (run !== this.sourceRun) {                                        // turned off, or replaced, while starting
      if (src !== this.edge) src.stop();
      if (this.source) return this.source;
      throw new Error("camera turned off");
    }
    this.source = src;
    this.bindFace(src);
    this.engine.refresh();
    return src;
  }

  private bindFace(src: SignalSource) {
    const prevMapping = this.faceMapping(this.inputsFor ?? this.s.channel);
    this.face = new FaceChannel(src, null);
    if (prevMapping) this.face.setMapping(prevMapping);
    if (this.face.runtime) this.face.runtime.holdMs = this.s.blinkMs;
    this.bar?.refresh();
    this.face.onLost = (lost) => this.onFaceLost(lost);
    this.paceCamera();
    src.onFrame((f) => {
      this.face!.frame(f);
      this.liveSignalsCb?.(f);
      // Natural blink counting for metrics (both eyes > 0.5).
      const b = ((f.signals.blinkL ?? 0) + (f.signals.blinkR ?? 0)) / 2 > 0.5;
      if (b && !this.blinkState) { this.blinkCount++; if (this.game) this.fatigue.blink(this.game.stats.timeMs); }
      this.blinkState = b;
    });
  }

  /** The face AI looks at least 20 times a second while the player steers, and rests in the menus. */
  private paceCamera() { this.source?.setMinHz?.(this.s.faceMenus || ["playing", "practice", "controls", "finetune", "coop", "turn", "discovery", "calib"].includes(this.screen) ? 20 : 10); }

  /** Use a given perception source (the Edge Engine panel and automated tests). */
  useSource(src: SignalSource) { this.sourceRun++; this.source = src; this.bindFace(src); if (this.inputsFor) this.configureInputs(this.inputsFor); }

  /** Camera off: stops the stream and returns the menus to mouse and keyboard. */
  stopCamera() {
    this.sourceRun++;
    if (this.source && this.source !== this.edge) this.source.stop();
    this.source = undefined; this.face = undefined;
    this.s.faceMenus = false; saveSettings(this.s);
    if (this.inputsFor) this.configureInputs(this.inputsFor);
    this.bar.refresh();
  }

  private async fallbackToBrowser() {
    if (this.source !== this.edge) return;
    toast("Edge Engine disconnected — switching to in-browser AI", "warn");
    this.source = undefined;
    try { await this.ensureSource(); if (this.inputsFor) this.configureInputs(this.inputsFor); } catch { toast("Camera unavailable — use keyboard or switch", "warn"); }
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
    if (this.inputsFor) this.configureInputs(this.inputsFor);
    this.engine.refresh();
  }

  setMapping(m: ControlMapping | null) {
    this.s.mapping = m;
    const ch = this.s.channel;
    if (m && (ch === "face" || ch === "head" || ch === "eyes")) this.s.mappings[ch] = m;
    this.face?.setMapping(m);
    if (this.face?.runtime) this.face.runtime.holdMs = this.s.blinkMs;
    this.saveSettings();
  }

  // ---------------------------------------------------------------- inputs
  controlModeFor(ch: Channel): ControlMode {
    switch (ch) {
      case "face": case "head": return this.s.mapping?.mode && this.s.mapping.mode !== "none" ? this.s.mapping.mode : "full3d";
      case "eyes": return this.s.mapping?.mode === "lanes2d" ? "lanes2d" : "scan";
      case "switch": return "scan";
      case "audio": return "lanes2d";            // left / middle / right is easy to hear
      default: return "full3d";
    }
  }

  /** Wire the Intent Bus for a channel. Keyboard & gamepad stay available for helpers in single player. */
  configureInputs(ch: Channel) {
    this.bus.stopAll(); this.pauseSwitch = false;
    this.bus.coop = ch === "coop";
    this.inputsFor = ch;
    this.voice = undefined;
    const menus = this.screen !== "playing";
    if (this.face) { const m = this.faceMapping(ch); if (this.face.runtime?.mapping !== m) this.face.setMapping(m); if (this.face.runtime) this.face.runtime.holdMs = this.s.blinkMs; }
    if (ch === "coop") {
      const { coopP1, coopP2 } = this.s;
      if (coopP1 === "face" && this.face) { this.face.player = 1; this.bus.add(this.face); }
      else if (coopP1 === "gamepad") this.bus.add(new GamepadProvider(1, 0));
      else this.bus.add(new KeyboardProvider(1, ["KeyA", "KeyD"], "keys-p1"));
      if (coopP2 === "keys") this.bus.add(new KeyboardProvider(2, ["ArrowUp", "ArrowDown", "Space"], "keys-p2"));
      else if (coopP2 === "gamepad") this.bus.add(new GamepadProvider(2, coopP1 === "gamepad" ? 1 : 0));
      else if (coopP2 === "switch") this.bus.add(new SwitchProvider(2, this.s.switchKey, true));
      else { this.voice = new VoiceProvider(2); this.bus.add(this.voice); }
      this.bus.add(new KeyboardProvider(2, ["KeyP", "Escape"], "keys-pause"));
    } else {
      this.bus.add(new KeyboardProvider(1));
      this.bus.add(new GamepadProvider(1));
      if (ch === "switch" || (menus && this.s.scanMenus)) this.bus.add(new SwitchProvider(1, this.s.switchKey));
      if (FACE.includes(ch) && this.face) { this.face.player = 1; this.bus.add(this.face); }
      if (ch === "voice" || this.s.voiceControl) { this.voice = new VoiceProvider(1); this.bus.add(this.voice); }
    }
    this.bus.providers.forEach((p) => p.start());
    if ((ch === "voice" && !menus) || (ch === "coop" && this.s.coopP2 === "voice")) this.startListening();
  }

  /**
   * Menu inputs: mouse, keyboard and gamepad always; scanning and face only if the player chose them.
   * The camera restarts by itself only for a player who uses face menus AND already allowed the camera;
   * the bar at the bottom then shows it with an Off button.
   */
  async setupMenuInputs(boot = false) {
    const ch = this.s.channel;
    this.fallback = null;
    this.configureInputs(ch);
    this.scanner.enabled = this.s.scanMenus; this.stepper.reset(); this.bar.refresh();
    if (!boot || this.face || !this.s.faceMenus || !FACE.includes(ch) || !this.s.mapping) return;
    try {
      const perm = await (navigator.permissions as any)?.query({ name: "camera" });
      if (perm?.state !== "granted") return;          // never pop a camera prompt by surprise
      await this.ensureSource();
      this.configureInputs(this.inputsFor ?? ch); this.bar.refresh();
    } catch { /* camera unavailable: other inputs still work */ }
  }

  stopScanning() { this.s.scanMenus = false; this.saveSettings(); this.setupMenuInputs(); this.scanner.clear(); }

  // ---------------------------------------------------------------- voice
  /** "Voice off" by voice: the microphone stays on only to hear "voice on". The switch or button turns it off completely. */
  voiceResting = false;
  private restVoice() { this.voiceResting = true; this.asked = []; this.numbers.hide(); this.lastGrammar = 0; this.say(T.voicePaused); this.bar.refresh(); }
  async setVoiceControl(on: boolean) {
    this.voiceResting = false;
    this.s.voiceControl = on; this.saveSettings();
    if (!on) { this.listener.stop(); this.numbers.hide(); if (this.screen !== "playing") this.setupMenuInputs(); this.say(T.voiceOff); return; }
    if (this.screen === "playing") { if (!this.voice && !this.coopOn) { this.voice = new VoiceProvider(1); this.bus.add(this.voice); } } else this.setupMenuInputs();
    if (await this.startListening()) this.say(T.voiceOn);
    else if (this.listener.state === "failed") { this.s.voiceControl = false; this.saveSettings(); toast(`Voice control could not start: ${this.listener.error}`, "warn", 7000); }
    this.bar.refresh();
  }
  private async startListening() {
    this.lastGrammar = 0; this.refreshGrammar();
    const ok = await this.listener.start({ edge: this.edge.connected && !!this.edge.hasVoice, lang: LANG_BCP47[this.s.lang] });
    if (ok) this.applyVoiceMode();
    return ok;
  }
  applyVoiceMode() { this.listener.setOpen(this.s.voiceMode !== "ptt"); this.lastGrammar = 0; this.bar.refresh(); }

  private get flying() { return this.screen === "playing" && !!this.game && !this.game.paused && this.game.state === "playing"; }
  /** Everything on screen that can be pressed by name: the menu plus the status bar. */
  voiceItems(): HTMLElement[] { return [...this.scanner.items(), ...this.bar.buttons()]; }
  /** Tell the offline recogniser which phrases make sense right now. */
  private refreshGrammar() {
    const now = performance.now();
    if (now - this.lastGrammar < 400) return;
    this.lastGrammar = now;
    if (this.voiceResting) { this.listener.setGrammar([...GLOBALS.voiceOn, "[unk]"]); return; }
    if (this.flying) { this.listener.setGrammar(["left", "right", "up", "down", "go up", "go down", "boost", "pause", "stop", "menu", "skip", "please", ...GLOBALS.voiceOff, "[unk]"]); return; }
    const items = this.voiceItems();
    const g = grammarFor(items.map(buttonNames), Math.min(99, items.length), this.practising ? ["left", "right", "up", "down", "boost", "pause"] : this.asked.length ? ["yes", "no"] : []);
    this.listener.setGrammar(this.s.voiceMode === "wake" ? [...g, ...WAKE_PHRASES, ...g.filter((x) => x !== "[unk]").map((x) => `${WAKE_PHRASES[0]} ${x}`)] : g);
  }

  /** The narrator's own voice in the microphone is not a command. */
  private isEcho(text: string) { const cur = clean(this.narrator.current), t = clean(text); return !!cur && !!t && ` ${cur} `.includes(` ${t} `); }

  /** Flight commands act on single words, as early as possible. */
  onSpokenWord(word: string) {
    if (this.isEcho(word) || this.voiceResting) return;
    this.acted.push(clean(word));
    if (this.flying || this.practising || this.screen === "coop") this.flightCommand(word);
  }
  private flightCommand(word: string) {
    if (this.voice?.hear(word)) this.caption(`Heard “${word.toLowerCase()}”`, "say");
  }

  /** A finished phrase: one clear action, or a question, or help — always with a caption and a sound. */
  onSpeech(text: string, final = true, conf = 1) {
    if (!final) { this.onSpokenWord(text); return; }
    let t = clean(text);
    if (t && this.isEcho(t)) return;
    // Words already acted on while they were being spoken must not act again when the phrase is final.
    const acted = this.acted.splice(0), fresh = t.split(" ").filter((w) => { const i = acted.indexOf(w); if (i >= 0) acted.splice(i, 1); return i < 0; });
    const said = (did: string) => { this.audio.heard(true); this.caption(`Heard “${t}” → ${did}`, "say"); };
    const missed = (line: Line, shown = line.en, every = 30_000) => { this.audio.heard(false); this.caption(shown, "warn"); this.speakAtMost(line, every); };
    if (!t) { const now = performance.now(); if (this.voiceResting || now - this.lastBlank < 4000) return; this.lastBlank = now; }       // a noisy room does not fill the screen
    if (this.voiceResting) { if (GLOBALS.voiceOn.includes(t)) { this.voiceResting = false; this.lastGrammar = 0; said("Voice control on"); this.say(T.voiceOn); this.bar.refresh(); } return; }
    if (GLOBALS.voiceOff.includes(t)) { said("Voice control resting"); this.restVoice(); return; }
    if (GLOBALS.skip.includes(t) && this.narrator.busy) { said("Skip"); this.narrator.stop(); return; }
    if (this.flying) {
      const key = keyword(t);
      if (key === "menu" || key === "back") { said("Pause menu"); this.togglePause(true); return; }
      if (!t.split(" ").some((w) => matchCommand(w))) { if (t || conf === 0) missed(T.notUnderstood); return; }
      fresh.filter((w) => matchCommand(w)).forEach((w) => this.flightCommand(w));
      return;
    }
    if (this.practising && t.split(" ").every((w) => matchCommand(w))) { fresh.forEach((w) => this.flightCommand(w)); return; }
    if (this.screen === "coop" && this.s.coopP2 === "voice" && ["up", "down", "boost"].includes(t)) { fresh.forEach((w) => this.flightCommand(w)); return; }
    const now = performance.now();
    if (this.s.voiceMode === "wake") {
      const rest = afterWakeWord(t);
      if (rest !== null) { this.awakeUntil = now + 6000; if (!rest) { this.audio.heard(true); this.caption("I'm listening…", "say"); return; } t = rest; }
      else if (now > this.awakeUntil) return;
    }
    if (!t || conf < 0.5) { missed(T.navHelp, "Didn't catch that. Say a button name or “show numbers”."); return; }

    const items = this.voiceItems();
    if (!items.some((el) => buttonNames(el).some((n) => clean(n) === t)) && soundsLikeNarrator(t, this.narrator.recent())) return;
    const press = (el: HTMLElement) => { this.asked = []; if (!this.s.showNumbers) this.numbers.hide(); said(buttonTitle(el)); this.awakeUntil = 0; el.click(); };
    const n = spokenNumber(t);
    if (n !== null && (this.s.showNumbers || this.asked.length)) {
      const el = (this.asked.length ? this.asked : items)[n - 1];
      if (el?.isConnected) press(el); else missed(T.navHelp, `There is no button ${n} here.`);
      return;
    }
    if (n !== null && n <= items.length) {                 // a number without badges: show them first, so nobody presses blind
      this.asked = items; this.numbers.show(items); this.audio.heard(true); this.caption(`Heard “${t}”. Every button has a number now. Say the number again.`, "say"); return;
    }
    if (this.asked.length) {                               // answering "Did you mean X or Y?"
      if (this.asked.length === 1 && ["yes", "yeah", "yes please", "ok", "okay", "select", "one"].includes(t) && this.asked[0].isConnected) { press(this.asked[0]); return; }
      if (["no", "nope", "neither", "cancel"].includes(t)) { this.asked = []; if (!this.s.showNumbers) this.numbers.hide(); said("OK, nothing pressed"); return; }
      const a = matchSpoken(t, this.asked.map(buttonNames));
      if (a.kind === "click") { press(this.asked[a.index]); return; }
    }
    const m = matchSpoken(t, items.map(buttonNames));
    if (m.kind === "click" && conf >= 0.65) { press(items[m.index]); return; }
    if (m.kind === "confirm" || m.kind === "click") {          // probably this one: ask, never guess
      this.asked = [items[m.index]]; this.numbers.show(this.asked);
      missed(T.whichOne, `Heard “${t}”. Did you mean “${buttonTitle(items[m.index])}”? Say yes or no.`, 8000);
      return;
    }
    if (m.kind === "ambiguous") {
      this.asked = [items[m.a], items[m.b]]; this.numbers.show(this.asked);
      const [a, b] = this.asked.map(buttonTitle);
      missed(T.whichOne, a === b ? `There are two “${a}” buttons. Say one or two.` : `Did you mean “${a}” (1) or “${b}” (2)?`, 8000);
      return;
    }
    if (m.kind === "none") { missed(T.navHelp, `Heard “${t}”. Didn't catch that. Say a button name or “show numbers”.`); return; }
    const paused = this.screen === "playing" && this.game?.paused;
    switch (m.name) {
      case "next": said("Next"); this.scanner.nudge(1); break;
      case "previous": said("Previous"); this.scanner.nudge(-1); break;
      case "select": if (document.querySelector(".scan-focus")) { said("Select"); this.scanner.activate(); } else { said("Highlight the first button"); this.scanner.nudge(1); } break;
      case "menu": said("Menu"); this.quitToMenu(); break;
      case "skip": { const b = items.find((el) => /^skip/i.test(buttonTitle(el))); if (b) press(b); else { said("Nothing to skip"); } break; }
      case "voiceOn": said("Voice control is already on"); break;
      case "back": said("Back"); if (paused) this.quitToMenu(); else this.back(); break;
      case "resume": if (paused) { said("Resume"); this.togglePause(false); } else missed(T.navHelp); break;
      case "pause": missed(T.navHelp, "There is nothing to pause here."); break;
      case "help": case "showNumbers": said("Show numbers"); this.s.showNumbers = true; this.saveSettings(); this.numbers.show(this.voiceItems()); this.say(T.numbersOn); break;
      case "hideNumbers": said("Hide numbers"); this.s.showNumbers = false; this.saveSettings(); this.numbers.hide(); break;
      case "scrollDown": case "scrollUp": said(m.name === "scrollDown" ? "Scroll down" : "Scroll up"); $("#screen").scrollBy({ top: (m.name === "scrollDown" ? 0.7 : -0.7) * innerHeight, behavior: this.s.reducedMotion ? "auto" : "smooth" }); break;
    }
  }
  private lastBlank = -1e9;
  private speakAtMost(line: Line, gapMs: number) {
    const now = performance.now();
    if (now - (this.coachLast[line.en] ?? -1e9) < gapMs) return;
    this.coachLast[line.en] = now;
    const cap = this.narrator.onSpeak; this.narrator.onSpeak = () => {};        // the caption is already on screen
    this.narrator.say(line, false); this.narrator.onSpeak = cap;
  }

  /** A short spoken hint, at most once per 20 s for each kind (never nags). */
  coach(key: keyof typeof T, gapMs = 20000) {
    const now = performance.now();
    if (now - (this.coachLast[key] ?? -1e9) < gapMs) return;
    this.coachLast[key] = now;
    if (this.flying && this.voiceDrives) this.caption(tr(T[key], this.s.lang), "warn"); else this.say(T[key], false);
  }

  // ---------------------------------------------------------------- game lifecycle
  /** Today's challenge is being flown (a track made from the date). */
  daily = false; newBest = false;
  ghosts: Ghost[] = []; private trace = new GhostRecorder();
  startDaily() { return this.startLevel(dailyFor().idx, "challenge", true); }
  async startLevel(idx: number, mode: GameMode = this.mode, daily = this.daily && idx === this.levelIdx && mode === this.mode) {
    this.levelIdx = idx; this.mode = mode; this.daily = daily;
    const level = daily ? dailyFor().level : LEVELS[idx];
    if (this.game && this.game.state === "playing") this.endSession(false);     // "Restart sky" keeps what was flown
    this.fallback = null;
    let ch: Channel = this.coopOn ? "coop" : this.s.channel;
    if (FACE.includes(ch) && (!this.s.mapping || this.s.mapping.mode === "none")) {       // nothing to steer with yet
      toast("Let's find your controls first", "info"); this.show(ch === "face" ? "discovery" : "calib", ch); return;
    }
    const needsFace = FACE.includes(ch) || (ch === "coop" && this.s.coopP1 === "face");
    if (needsFace && !this.face) {
      toast("Starting camera…", "info", 1500);
      try { await this.ensureSource(); }
      catch {
        // For this flight only: the player's own channel stays saved.
        toast(ch === "coop" ? "Camera unavailable. Player 1 can steer with A and D." : "Camera unavailable. Using keyboard or switch for this flight", "warn", 6000);
        if (ch !== "coop") ch = this.fallback = this.controlModeFor(ch) === "scan" ? "switch" : "keys";
      }
    }
    this.screen = "playing";
    this.configureInputs(ch);
    const control = this.controlModeFor(ch);
    this.clearGame();
    this.pinnedFor = 0; this.lastBoostMs = 0;
    this.game = new Game(level, { mode, control, speedScale: this.s.speed, assist: this.s.assist, ddaLocked: this.s.ddaLocked, coop: ch === "coop", grid: ch === "voice", slowmo: !this.s.reducedMotion });
    // Others who already flew this Challenge, or else the player's own best flight, fly along.
    const best = !this.s.ghosts || this.game.endless || daily || ch === "coop" ? null : loadGhost(level.id);
    this.ghosts = !this.s.ghosts ? [] : this.match?.ghosts.length ? [...this.match.ghosts] : best ? [{ ...best, name: "My best", color: GHOST_COLORS[0] }] : [];
    this.ghostView.set(this.ghosts); this.trace = new GhostRecorder(); this.newBest = false;
    this.fatigue = new FatigueMonitor();
    this.scan = new ScanController(3, this.s.scanMs);
    this.s.lastLevel = idx; saveSettings(this.s); if (!daily) recordTry(loadProgress(), level.id);
    this.world.setTheme(level.theme); this.menuTheme = level.theme;
    this.lanes.group.visible = this.game.lanesMode;
    if (!this.game.endless) { this.gate = makeGate(-level.length - 3); this.world.scene.add(this.gate); }
    this.charkhi.line.visible = ch === "coop";
    this.bird.setTrail(ch === "coop" ? 0xffa630 : undefined);
    this.audio.unlock();
    this.audio.startAmbient(level.theme === "monsoon");
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.show("playing");
    this.hud.build();
    this.startedAt = Date.now(); this.saved = false; this.restPrompts = 0;
    this.metricBuf = []; this.lastMetric = 0; this.blinkCount = 0;
    const lt = LEVEL_TEXT[level.id];
    const how = control === "scan" ? [T.howScan] : ch === "voice" ? [T.howVoice] : ch === "audio" ? [T.howAudio] : ch === "coop" ? [T.howCoop] : [];
    this.say([lt.name, ...(this.game.endless ? [] : [GOAL_TEXT[level.id]]), ...how]);
  }

  clearGame() {
    if (this.gate) { this.world.scene.remove(this.gate); this.gate = undefined; }
    this.world.bank = 0; this.world.fovKick = 0;
    this.views.forEach((v) => this.world.scene.remove(v));
    this.views.clear();
    this.flock.clear(); this.ghostView.set([]);
    this.game = undefined;
  }

  togglePause(force?: boolean, reason = "") {
    const g = this.game; if (!g || g.state !== "playing") return;
    const was = g.paused;
    g.paused = force ?? !g.paused;
    this.pausedByFace = g.paused && reason === "face";
    this.hud.setPaused(g.paused, reason);
    if (g.paused === was) return;
    // A player who scans menus needs their switch in the pause menu too, whatever they fly with.
    if (this.s.scanMenus && !this.bus.has("switch") && g.paused) { const sw = new SwitchProvider(this.bus.coop ? 2 : 1, this.s.switchKey); this.bus.add(sw); sw.start(); this.pauseSwitch = true; }
    else if (!g.paused && this.pauseSwitch) { this.bus.remove("switch"); this.pauseSwitch = false; }
    if (g.paused) this.say(reason === "face" ? T.faceLost : T.pause);
    else this.say(T.resume);
  }

  private onFaceLost(lost: boolean) {
    this.hud.faceLost(lost);
    if (this.game) this.fatigue.faceLost(this.game.stats.timeMs);
    const usingFace = FACE.includes(this.inputsFor) || (this.inputsFor === "coop" && this.s.coopP1 === "face");
    if (this.screen !== "playing" || !usingFace) return;
    if (lost && !this.game?.paused) this.togglePause(true, "face");
    else if (!lost && this.pausedByFace) setTimeout(() => { if (this.pausedByFace) this.togglePause(false); }, 1200);
  }

  quitToMenu() {
    if (this.game?.state === "playing") this.endSession(false);
    this.narrator.stop();
    this.leaveSky();
    const host = this.match?.host;
    this.show("menu");
    if (host && host !== activePlayer().id) { this.switchPlayer(host); this.show("menu"); }
    this.setupMenuInputs();
  }

  // ---------------------------------------------------------------- Challenge with several players
  startMatch(players: string[], levelIdx: number) { this.forMatch = false; this.match = newMatch(players, levelIdx, activePlayer().id); this.nextTurn(); }
  /** Hands the game to the next player, or shows the comparison when everyone has flown. */
  nextTurn() {
    const m = this.match; if (!m) return;
    if (m.turn < m.players.length) { this.switchPlayer(m.players[m.turn], true); this.show("turn"); this.setupMenuInputs(); this.say(T.nextPlayer); return; }
    this.switchPlayer(m.host); this.show("compare", m.id); this.setupMenuInputs(); this.say(T.matchDone);
  }

  private leaveSky() {
    this.audio.stopAmbient();
    this.clearGame();
    this.lanes.group.visible = false; this.charkhi.line.visible = false; this.escort.group.visible = false;
    this.bird.setTrail();
  }

  /** Co-op "Swap roles": names trade places; each player then picks and tests their own input. */
  swapCoop() { this.s.coopNames = [this.s.coopNames[1], this.s.coopNames[0]]; saveSettings(this.s); this.show("coop"); toast("Roles swapped. Test your new controls", "good"); }

  /** Saves the flight on this device at once, then syncs when there is a connection. */
  private endSession(completed: boolean) {
    const g = this.game; if (!g || this.saved) return;
    this.saved = true;
    if (g.state === "playing" && g.stats.timeMs < 3000) return;                   // a mis-click, not a flight
    if (g.opt.control === "scan" && Math.abs(this.scan.periodMs - this.s.scanMs) > 20) { this.s.scanMs = Math.round(this.scan.periodMs); saveSettings(this.s); }   // keep the speed that suited the player
    const p = activePlayer(), lat = this.source?.stats(), engine = this.source ? (this.source === this.edge ? this.edge.stats().device || "EDGE" : "browser") : "none";
    this.lastFlight = {
      id: crypto.randomUUID?.() ?? `f-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, player: p.id, name: p.name, startedAt: this.startedAt,
      level: g.level.id, mode: g.opt.mode, channel: this.dbChannel(), engine: engine.replace(/[^\w.\-]/g, "-").slice(0, 12), durationMs: Math.round(g.stats.timeMs),
      score: g.stats.score, stars: g.stars(), completed, diyas: g.stats.diyas, freed: g.stats.freed, hits: g.stats.hits, latencyMs: lat ? Math.round(lat.latP50 * 10) / 10 : 0,
      accuracy: g.accuracy === null ? null : Math.round(g.accuracy * 1000) / 1000, controls: this.coopOn ? "" : controlsSummary(this), ...(this.match && (g.state !== "playing") ? { matchId: this.match.id } : {}),
      ...summarise(this.metricBuf), restPrompts: this.restPrompts, metrics: thin(this.metricBuf), synced: false,
    };
    this.api.history.put(this.lastFlight).then(() => this.api.sync());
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
    this.particles.update(dt); this.sparks.update(dt);
    this.world.render();
    if (this.listener.active) this.refreshGrammar();
    this.numbers.tick(now, this.s.showNumbers && this.s.voiceControl && !this.flying ? () => this.voiceItems() : null);
    this.bar.tick(now);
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

  private friends = new MenuFriends(this.world.scene);
  /** Smaller and shorter-lived than the flight sparks, so they never drift up to the camera as big blurs. */
  private sparks = new Particles(this.world.scene, 0.12, 0.6);
  private sparkAt = 0;
  /** Two small birds and a few kites keep the menu's bird company, and it leaves a trail of diya sparks. Purely decoration. */
  private menuLife(dt: number, now: number, b: { x: number; y: number; z: number }) {
    const calm = this.s.reducedMotion;
    this.friends.update(dt, now / 1000, b, calm, this.menuTheme === "menu" || this.menuTheme === "sankranti");
    if (calm || !this.gap || now - this.sparkAt < 110) return;
    this.sparkAt = now;
    this.sparks.burst(new THREE.Vector3(b.x + (Math.random() - 0.5) * 0.6, b.y - 0.1, b.z + 1), [0xffd166, 0xffa640, 0xff8fab][Math.floor(Math.random() * 3)], 3, 0.9);
  }
  private flightBand: HTMLElement | null = null;
  private gap: { y: number; h: number } | null = null; private gapAt = 0; private gapNew = true;
  /** The open strip of sky on this screen (middle and height), or null when panels fill it. */
  private openSky(): { y: number; h: number } | null {
    const band = this.flightBand?.getBoundingClientRect();
    if (band && band.height > 60) return { y: band.top + band.height / 2, h: band.height };
    let low = 0; for (const e of $("#screen").querySelectorAll(".page > *")) low = Math.max(low, e.getBoundingClientRect().bottom);
    const h = innerHeight - 70 - low;
    return low && h > 130 ? { y: low + h / 2, h: Math.min(h, 260) } : null;
  }
  private menuFrame(dt: number, now: number) {
    const b = this.menuBird;
    b.z -= dt * 6;
    if (this.s.reducedMotion) b.z += dt * 4.5;
    let tx = this.s.reducedMotion ? 0 : Math.sin(now / 2100) * 2.1 + Math.sin(now / 5300) * 0.7, ty = this.s.reducedMotion ? 1.4 : 1.4 + Math.sin(now / 1050) * 0.38;
    // During discovery, the bird mirrors your head so you can see the camera is working.
    const sig = this.face?.last?.signals;
    if (this.screen === "discovery" && sig && this.face?.last?.face) { tx = -(sig.headYaw ?? 0) / 6; ty = 1.4 + (sig.headPitch ?? 0) / 8; }
    const px = b.x, py = b.y;
    b.x += (tx - b.x) * Math.min(1, dt * 3); b.y += (ty - b.y) * Math.min(1, dt * 3);
    this.bird.soaring = true;
    this.bird.update(dt, b.x, b.y, b.z, -(b.x - px) / dt * 0.08, (b.y - py) / dt * 0.06, false, false);
    this.menuLife(dt, now, b);
    this.placeShadow(b.x, b.y, b.z);
    // The bird flies where the screen is open: its own band on the home screen, below the cards elsewhere. No room: no bird.
    if (now - this.gapAt > 400) { this.gapAt = now; this.gap = this.openSky(); }
    const r = this.gap, k = this.s.reducedMotion || this.gapNew ? 1 : Math.min(1, dt * 4), far = Math.max(6.5, 1900 / (r?.h ?? 190));
    this.gapNew = false;
    this.world.low = this.world.low ? this.world.low + (far - this.world.low) * k : far;
    this.world.update(dt, b.x, b.y, b.z, 6);
    this.world.aim(new THREE.Vector3(0, 1.4, b.z), innerWidth / 2, r ? r.y : innerHeight * 0.45, k);
    if (!r) { this.bird.hide(); this.friends.group.visible = false; }
    if (this.screen !== "loading") {
      const i = this.bus.read(now);
      this.practiceCb?.(i, now);
      if (this.screen === "discovery" || this.screen === "calib") { if (!this.liveSignalsCb) this.menuInput(i, now, false); }
      else this.menuInput(i, now);
    }
    this.engine.tick(now);
  }

  /** Any channel can drive a menu, but only in the way the player chose. Nothing here moves by itself. */
  private menuInput(i: ReadIntent, now: number, face = true) {
    const keys = i.abs || i.src.startsWith("key") ? [0, 0] : [Math.round(i.steer[0]), Math.round(i.steer[1])];
    const tap = !!(keys[0] || keys[1]) && !this.keyWas[0] && !this.keyWas[1];       // one step per press
    this.keyWas = [keys[0], keys[1]];
    if (this.practising) return;                          // the controls only light up now
    if (i.actionHeld || (face && this.s.faceMenus && this.face?.lastOut?.actionHeld)) this.scanner.wait(now);      // what the player started to choose is what they get
    this.scanner.tick(now);
    if (tap && this.screen !== "coop") this.scanner.nudge(keys[0] || -keys[1]);
    const faceOn = face && this.s.faceMenus && !this.scanner.isQuiet(now);
    if (faceOn && !this.s.scanMenus && i.abs) { const d = this.stepper.update(i.steer[0], now); if (d) this.scanner.nudge(d); }
    else if (!faceOn) this.stepper.reset();
    if (!i.action) return;
    // The switch chooses only while scanning is running; the face only while the player lets it drive the menus.
    if (i.actionSrc === "switch" ? this.s.scanMenus && !this.scanner.isQuiet(now) : !i.actionSrc?.startsWith("face") || faceOn) this.scanner.activate();
  }

  private playFrame(dt: number, now: number) {
    const g = this.game!;
    this.world.unaim(); this.bird.soaring = false; this.friends.group.visible = false;
    const intent = this.bus.read(now);
    if (intent.pause) this.togglePause();
    else if (g.paused) { this.menuInput(intent, now); if (this.game !== g) return; intent.action = false; intent.step = undefined; }
    let lane: number | undefined;
    if (!g.paused && g.opt.control === "scan") {
      if (intent.actionHeld || this.face?.lastOut?.actionHeld) this.scan.wait(dt * 1000);
      if (this.scan.tick(now)) this.audio.tick();
      if (intent.action) { lane = this.scan.press(now); intent.action = false; }
      if (intent.lane !== undefined) lane = intent.lane;
    }
    if (!g.paused) for (let k = 0; k < this.simSteps; k++) g.update(dt, { steer: intent.steer, abs: intent.abs, absY: intent.absY, action: k === 0 && intent.action, lane: k ? undefined : lane, step: k ? undefined : intent.step });
    const ending = g.state === "complete" && !g.endless;
    if (ending) g.coast(dt);
    for (const ev of g.drainEvents()) this.onEvent(ev);

    // Sync visuals.
    const B = g.bird;
    this.bird.update(g.paused ? 0 : dt, B.x, B.y, B.z, B.roll, B.pitch, g.boostT > 0, g.invuln > 0 && !this.s.photosafe);
    this.flock.update(dt, B.x, B.y, B.z);
    if (g.state === "playing" && !g.paused) this.trace.push(g.stats.timeMs, B);
    this.ghostView.update(g.paused ? 0 : dt, g.stats.timeMs, B, this.s.reducedMotion);
    const storm = g.level.theme === "monsoon";
    for (const e of g.entities) {
      let v = this.views.get(e.id);
      if (!v && !e.done) { v = makeEntityMesh(e, storm, this.s.contrast); this.views.set(e.id, v); this.world.scene.add(v); }
      if (v) {
        if (e.done && e.kind !== "gust" && e.kind !== "string" && e.kind !== "bolt") { this.world.scene.remove(v); this.views.delete(e.id); }
        else animateEntity(v, e, this.s.reducedMotion ? 0 : now / 1000);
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
    if (this.charkhi.line.visible) this.charkhi.update(new THREE.Vector3(B.x, B.y, B.z), this.world.camera, now / 1000, intent.players?.[1].steer ?? 0, dt);
    this.escort.update(g.level.moment.kind === "escort" && g.inMoment && !ending, dt, B.x, B.y, B.z, now / 1000, this.s.reducedMotion);
    if (!g.paused && g.state === "playing") this.audio.pulse(g.endless ? 0 : Math.max(g.inMoment ? 0.4 : 0, g.combo >= 10 ? 0.5 : g.combo >= 5 ? 0.3 : 0, (g.progress - 0.75) * 4));
    if (ending && !this.s.reducedMotion && Math.random() < dt * 5) this.particles.burst(new THREE.Vector3(B.x + (Math.random() - 0.5) * 12, B.y + 1 + Math.random() * 5, B.z - 9), [0xffd166, 0xff5f8a, 0x5ce1e6][Math.floor(Math.random() * 3)], 40, 6);

    // Spatial audio beacon → next collectible (and danger cue for clouds right ahead).
    if (this.beacons.enabled && !g.paused) {
      const ahead = g.entities.filter((e) => !e.done && e.z < B.z - 1 && e.z > B.z - 40);
      const tgt = ahead.filter((e) => e.kind === "diya" || e.kind === "ring" || e.kind === "cage").sort((a, b) => b.z - a.z)[0];
      const danger = ahead.filter((e) => (e.kind === "cloud" || e.kind === "bolt") && e.z > B.z - 14 && Math.abs(e.x - B.x) < 1.9 && (e.kind === "bolt" || Math.abs(e.y - B.y) < 2.2))[0]
        ?? ahead.filter((e) => e.kind === "string" && e.z > B.z - 14 && Math.abs(e.y - B.y) < 0.9 && B.x > Math.min(e.x, e.x2!) - 0.5 && B.x < Math.max(e.x, e.x2!) + 0.5).map((e) => ({ ...e, x: B.x }))[0];
      const t = danger ?? tgt;
      if (t) this.beacons.update({ dx: t.x - B.x, dy: t.y - B.y, dz: t.z - B.z, kind: danger ? "danger" : "good" }, now / 1000);
    }

    this.hud.update(now, intent);
    // Coaching: tell the player kindly what to change when a movement isn't working.
    const faceCh = FACE.includes(this.inputsFor);
    if (faceCh && !g.paused && g.opt.control !== "scan") {
      this.pinnedFor = intent.abs && Math.abs(intent.steer[0]) > 0.95 ? this.pinnedFor + dt : 0;
      if (this.pinnedFor > 5) { this.pinnedFor = 0; this.coach("centreHead"); }
      if (g.boostT > 0) this.lastBoostMs = g.stats.timeMs;
      if (this.face?.runtime?.mapping.action && g.stats.timeMs - this.lastBoostMs > 45000) { this.lastBoostMs = g.stats.timeMs; this.coach("holdBoost", 60000); }
    }
    this.engine.tick(now);
    if (!g.paused) this.logMetrics();

    if (g.state !== "playing" && this.finishing !== g) {
      this.finishing = g;
      const done = g.state === "complete";
      this.endSession(done);
      this.audio.stopAmbient();
      const stars = g.stars();
      const p = activePlayer(), progress = loadProgress(), ranked = done && !g.endless && !g.opt.coop && !this.daily, locked = BIRD_PALETTES.map((_, i) => paletteLocked(i, this.s.unlockAll));
      if (ranked) { const was = loadBest()[g.level.id]?.score ?? 0; this.newBest = was > 0 && g.stats.score > was; if (g.stats.score >= was) saveGhost(g.level.id, this.trace.done(p.name, g.stats.score)); }
      if (done && !g.endless && !this.daily) saveBest(g.level.id, stars, g.stats.score);
      if (this.match && done) this.match.ghosts.push(this.trace.done(p.name, g.stats.score, GHOST_COLORS[this.match.turn % GHOST_COLORS.length]));
      if (this.daily && done && recordDaily(progress)) { saveProgress(progress); setTimeout(() => this.say(T.dailyDone, false), 1500); }
      else if (this.newBest) setTimeout(() => this.say(T.newBest, false), 1500);
      this.celebrate(recordRun(progress, { daily: this.daily, levelId: g.level.id, completed: done && !g.endless, stars, diyas: g.stats.diyas, freed: g.stats.freed, hits: g.stats.hits, maxCombo: g.stats.maxCombo, mode: g.opt.mode, coop: g.opt.coop, timeMs: g.stats.timeMs }, LEVELS.length));
      BIRD_PALETTES.forEach((b, i) => { if (locked[i] && !paletteLocked(i)) toast(`New colours for your bird: ${b.name}`, "good", 6000); });
      setTimeout(() => { if (this.game !== g) return; if (this.match) { this.match.turn++; this.leaveSky(); this.nextTurn(); return; } this.show("results"); this.configureInputs(this.s.channel); }, g.endless ? 300 : done ? (this.s.reducedMotion ? 1200 : 3200) : 1200);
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
        this.audio.collect(ev.combo); this.hud.float(p(ev.e.x, ev.e.y, ev.e.z), ev.points, ev.by); if (ev.by) this.audio.coopCue(ev.by); this.particles.burst(p(ev.e.x, ev.e.y, ev.e.z), 0xffc04a, 26, 4);
        if (ev.combo === 5 || ev.combo % 10 === 0) this.cheer(CHEERS);
        break;
      case "ring": this.audio.ring(ev.boosted); this.hud.float(p(ev.e.x, ev.e.y, ev.e.z), ev.points, ev.by); if (ev.by) this.audio.coopCue(ev.by); this.particles.burst(p(ev.e.x, ev.e.y, ev.e.z), 0x5ce1e6, 40, 6); if (ev.boosted) this.cheer(CHEERS, 0.5); break;
      case "free":
        this.audio.free(); this.flock.add(p(ev.e.x, ev.e.y, ev.e.z)); this.particles.burst(p(ev.e.x, ev.e.y, ev.e.z), 0xffd166, 50, 5);
        this.hud.float(p(ev.e.x, ev.e.y, ev.e.z), 50, ev.by); if (ev.by) this.audio.coopCue(ev.by);
        this.lastCheer = performance.now(); this.say(T.freed, false);
        break;
      case "hit":
        if (ev.e.kind === "string" || ev.e.kind === "bolt") this.audio.stringHit(ev.e.kind === "bolt"); else this.audio.hit();
        this.particles.burst(p(g.bird.x, g.bird.y, g.bird.z), 0xd6336c, 30, 5);
        this.world.shake = this.s.reducedMotion || !this.s.shake ? 0 : 0.35;
        if (!g.noFail && ev.feathers > 0) this.caption(`${ev.feathers} feather${ev.feathers === 1 ? "" : "s"} left`, "bad");
        this.cheer(COMFORT, 0.4);
        break;
      case "boost": this.audio.boost(); break;
      case "close": this.audio.close(); this.hud.float(p(g.bird.x, g.bird.y + 0.8, g.bird.z - 1), ev.points, 0, "Close!"); this.particles.burst(p(g.bird.x, g.bird.y, g.bird.z), 0xffffff, 14, 3); break;
      case "power": this.audio.power(ev.power); this.particles.burst(p(ev.e.x, ev.e.y, ev.e.z), ev.power === "shield" ? 0x5ce1e6 : ev.power === "magnet" ? 0xff5f8a : 0xffd166, 60, 6); this.say(ev.power === "shield" ? T.shieldGot : ev.power === "magnet" ? T.magnetGot : T.doubleGot, false); break;
      case "shielded": this.audio.shielded(); this.particles.burst(p(g.bird.x, g.bird.y, g.bird.z), 0x5ce1e6, 60, 6); break;
      case "gust": this.audio.gust(ev.dir); this.hud.wind(ev.dir); break;
      case "goal": this.audio.goal(); this.hud.goal(ev.goal); this.say(ev.goal === "diyas" ? T.goalDiyas : ev.goal === "birds" ? T.goalBirds : T.goalRings, false); break;
      case "moment": { const line = MOMENT_TEXT[ev.title]; this.hud.banner(ev.title, line?.en.split("! ")[1] ?? ""); this.lastCheer = performance.now(); if (line) this.say(line, false); break; }
      case "near": this.hud.banner("The lantern gate is close!", ""); this.say(T.nearGate, false); break;
      case "lightning": this.world.lightning(); this.audio.thunder(); break;
      case "tutorial": { const line = TUTORIAL_TEXT[ev.text]; this.hud.tutorial(line ? tr(line, this.s.lang) : ev.text); this.lastCheer = performance.now(); if (line) this.say(line, false); break; }
      case "lane": break;
      case "complete": if (g.endless) { this.say(T.freeDone); break; } this.hud.banner("Lantern gate reached!", "");  this.audio.gate(); this.particles.burst(p(g.bird.x, g.bird.y + 1, g.bird.z - 3), 0xffd166, 120, 9); this.say(completeLine(g.stars())); break;
      case "fail": this.audio.fail(); this.say(T.fail); break;
      default: break;
    }
  }

  // ---------------------------------------------------------------- metrics & rest suggestions
  private logMetrics() {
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
      g.slowFactor = 0.85; this.restPrompts++;
      this.hud.rest();
      this.say([T.rest, ...(FACE.includes(this.inputsFor) ? [T.restHint] : [])]);
      this.fatigue.simulated = false;
    }
  }

  /** Plays the two beacon sounds used by audio-first play. */
  beaconDemo(kind: "good" | "danger") {
    this.audio.unlock();
    const was = this.beacons.enabled; this.beacons.enabled = true;
    const t0 = performance.now();
    const tick = setInterval(() => { const k = (performance.now() - t0) / 1800; if (k >= 1) { clearInterval(tick); this.beacons.enabled = was; return; } this.beacons.update({ dx: -4 + 8 * k, dy: 0, dz: -8, kind }, performance.now() / 1000); }, 60);
  }

  engineStats(): EngineStats | null { return this.source?.stats() ?? (this.edgeUp ? this.edge.stats() : null); }
}

const app = new App();
(window as any).pankh = app; // handy for demos & debugging
