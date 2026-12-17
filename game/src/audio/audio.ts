import { LANG_BCP47, type Lang, voiceKey, SFX, type Line } from "../i18n";

/**
 * Procedural audio (no asset files → tiny, offline): diya chimes on a pentatonic scale,
 * ring whooshes, bird chirps, thunder, a tanpura-like drone, rain. Every sound raises a
 * caption ("every sound has a caption") through onCaption.
 */
const SA = 261.63; // C4 as Sa
const SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2]; // Sa Re Ga Pa Dha Sa' Re' Ga'

export class AudioEngine {
  ctx?: AudioContext;
  master?: GainNode;
  sfxBus?: GainNode;
  musicBus?: GainNode;
  private drone: OscillatorNode[] = [];
  private rainSrc?: AudioBufferSourceNode;
  private noise?: AudioBuffer;
  volume = 0.8;
  music = 0.5;
  onCaption: (text: string, kind?: string) => void = () => {};
  lang: Lang = "en";
  private cap(key: string, kind: string, suffix = "") { const l: Line | undefined = SFX[key]; this.onCaption((l ? l[this.lang] ?? l.en : key) + suffix, kind); }

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const C = window.AudioContext || (window as any).webkitAudioContext;
    this.ctx = new C();
    this.master = this.ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain(); this.sfxBus.connect(this.master);
    this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = this.music * 0.35; this.musicBus.connect(this.master);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } // brown-ish noise
  }

  /** Lower the drone/rain while the narrator speaks, so every word is clear. */
  duck(on: boolean) {
    if (!this.ctx || !this.musicBus) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.linearRampToValueAtTime(this.music * 0.35 * (on ? 0.3 : 1), t + 0.25);
    if (this.sfxBus) { this.sfxBus.gain.cancelScheduledValues(t); this.sfxBus.gain.linearRampToValueAtTime(on ? 0.6 : 1, t + 0.2); }
  }

  setVolume(v: number) { this.volume = v; if (this.master) this.master.gain.value = v; }
  setMusic(v: number) { this.music = v; if (this.musicBus) this.musicBus.gain.value = v * 0.35; }

  private tone(freq: number, dur: number, type: OscillatorType = "sine", gain = 0.25, when = 0, bus = this.sfxBus) {
    if (!this.ctx || !bus) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }

  private noiseBurst(dur: number, f0: number, f1: number, gain = 0.3, q = 1) {
    if (!this.ctx || !this.noise || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxBus); s.start(t); s.stop(t + dur);
  }

  collect(combo: number) {
    const n = SCALE[Math.min(SCALE.length - 1, (combo - 1) % SCALE.length)];
    this.tone(SA * n * 2, 0.5, "sine", 0.18); this.tone(SA * n * 4, 0.3, "triangle", 0.05, 0.02);
    this.cap("chime", "good", combo > 2 ? ` ×${combo}` : "");
  }
  ring(boosted: boolean) { this.noiseBurst(0.5, 300, 2400, 0.35, 0.8); if (boosted) this.tone(SA * 3, 0.4, "triangle", 0.1); this.cap(boosted ? "ringBoost" : "ring", "good"); }
  free() { for (let i = 0; i < 4; i++) this.tone(1800 + i * 300, 0.12, "sine", 0.12, i * 0.09); this.cap("free", "good"); }
  hit() { this.tone(90, 0.4, "sawtooth", 0.25); this.noiseBurst(0.35, 600, 120, 0.4); this.cap("hit", "bad"); }
  stringHit(bolt = false) { this.tone(220, 0.25, "square", 0.12); this.tone(160, 0.3, "square", 0.1, 0.08); this.cap(bolt ? "bolt" : "string", "bad"); }
  boost() { if (!this.ctx) return; const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime; o.type = "sawtooth"; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(720, t + 0.35); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4); const f = this.ctx.createBiquadFilter(); f.frequency.value = 1500; o.connect(f); f.connect(g); g.connect(this.sfxBus!); o.start(t); o.stop(t + 0.45); this.cap("boost", "info"); }
  thunder() { this.noiseBurst(2.2, 180, 40, 0.7, 0.5); this.cap("thunder", "info"); }
  gust(dir: number) { this.noiseBurst(1.0, 500, 900, 0.2, 0.6); this.cap(dir > 0 ? "gustR" : "gustL", "info"); }
  close() { this.noiseBurst(0.22, 900, 3200, 0.16, 1.2); this.tone(SA * 5, 0.12, "sine", 0.06, 0.04); this.cap("close", "good"); }
  power(kind: "shield" | "magnet" | "double") { (kind === "shield" ? [0, 3, 5] : kind === "magnet" ? [5, 4, 5] : [0, 5, 7]).forEach((k, i) => this.tone(SA * SCALE[k] * 2, 0.3, "triangle", 0.12, i * 0.08)); this.cap(kind, "good"); }
  shielded() { this.tone(SA * 1.5, 0.5, "sine", 0.18); this.tone(SA * 3, 0.4, "sine", 0.08, 0.05); this.cap("shielded", "good"); }
  gate() { [0, 2, 4, 5, 7].forEach((k, i) => this.tone(SA * (SCALE[k] ?? 2), 0.7, "triangle", 0.14, i * 0.12)); this.cap("gate", "good"); }
  warmupDone() { [0, 2, 4, 7].forEach((k, i) => this.tone(SA * (SCALE[k] ?? 2), 0.5, "sine", 0.12, i * 0.1)); this.cap("warmup", "good"); }
  fail() { [5, 3, 1, 0].forEach((k, i) => this.tone(SA * SCALE[k], 0.5, "triangle", 0.12, i * 0.18)); this.cap("fail", "bad"); }
  heard(ok: boolean) { if (ok) { this.tone(SA * 2, 0.07, "sine", 0.1); this.tone(SA * 3, 0.09, "sine", 0.1, 0.07); } else this.tone(SA * 0.75, 0.16, "sine", 0.1); }
  goal() { [2, 4, 7].forEach((k, i) => this.tone(SA * SCALE[k], 0.35, "triangle", 0.12, i * 0.1)); this.cap("goal", "good"); }
  /** Who did it, by ear: P1 is a low note on the left, P2 a high note on the right. */
  coopCue(by: 1 | 2) {
    if (!this.ctx || !this.sfxBus) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner(), t = this.ctx.currentTime;
    p.pan.value = by === 1 ? -0.8 : 0.8; o.frequency.value = by === 1 ? SA : SA * 2; o.type = "triangle";
    g.gain.setValueAtTime(0.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g); g.connect(p); p.connect(this.sfxBus); o.start(t); o.stop(t + 0.2);
  }
  private nextBeat = 0;
  /** A soft hand-drum pulse that grows as the lantern gate gets near. Call every frame; 0 = silent. */
  pulse(intensity: number) {
    if (!this.ctx || !this.musicBus || intensity <= 0 || this.ctx.currentTime < this.nextBeat) return;
    this.nextBeat = this.ctx.currentTime + 0.62 - 0.22 * intensity;
    this.tone(SA / 4, 0.16, "sine", 0.5 * intensity, 0, this.musicBus); this.tone(SA / 2, 0.08, "triangle", 0.18 * intensity, 0.2, this.musicBus);
  }
  select() { this.tone(SA * 2, 0.08, "sine", 0.1); }
  tick() { this.tone(SA * 3, 0.04, "sine", 0.05); }
  discoveryBeep(move: boolean) { this.tone(move ? SA * 3 : SA * 1.5, 0.12, "sine", 0.12); }

  startAmbient(rain: boolean) {
    this.stopAmbient();
    if (!this.ctx || !this.musicBus) return;
    // Tanpura-like drone: Pa – Sa' – Sa' – Sa with slow detune beating, low-passed.
    const lp = this.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900; lp.connect(this.musicBus);
    [[SA / 2 * 1.5, 0.05], [SA, 0.06], [SA * 1.003, 0.05], [SA / 2, 0.08], [SA * 2, 0.015]].forEach(([f, gv]) => {
      const o = this.ctx!.createOscillator(); o.type = "sawtooth"; o.frequency.value = f;
      const g = this.ctx!.createGain(); g.gain.value = gv;
      const lfo = this.ctx!.createOscillator(); lfo.frequency.value = 0.1 + Math.random() * 0.2;
      const lg = this.ctx!.createGain(); lg.gain.value = gv * 0.5; lfo.connect(lg); lg.connect(g.gain); lfo.start();
      o.connect(g); g.connect(lp); o.start();
      this.drone.push(o, lfo);
    });
    if (rain && this.noise) {
      const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 1800;
      const g = this.ctx.createGain(); g.gain.value = 0.25;
      s.connect(f); f.connect(g); g.connect(this.musicBus); s.start();
      this.rainSrc = s;
    }
  }
  stopAmbient() { this.drone.forEach((o) => { try { o.stop(); } catch { /* */ } }); this.drone = []; try { this.rainSrc?.stop(); } catch { /* */ } this.rainSrc = undefined; }
}

/**
 * Spatial audio beacons for low-vision players: an HRTF-panned pulse placed at the next diya or
 * ring; pulses get faster as it gets closer and pitch encodes height (higher = above you).
 */
export class SpatialBeacons {
  private panner?: PannerNode;
  private gain?: GainNode;
  private nextPulse = 0;
  enabled = false;
  constructor(private audio: AudioEngine) {}

  private ensure() {
    const ctx = this.audio.ctx;
    if (!ctx || this.panner) return;
    this.panner = new PannerNode(ctx, { panningModel: "HRTF", distanceModel: "inverse", refDistance: 2, maxDistance: 60, rolloffFactor: 0.8 });
    this.gain = ctx.createGain(); this.gain.gain.value = 0.9;
    this.panner.connect(this.gain); this.gain.connect(this.audio.master!);
  }

  /** dx,dy,dz relative to the bird (−z is ahead). */
  update(target: { dx: number; dy: number; dz: number; kind: string } | null, nowSec: number) {
    if (!this.enabled || !target) return;
    this.ensure();
    const ctx = this.audio.ctx; if (!ctx || !this.panner) return;
    this.panner.positionX.value = target.dx; this.panner.positionY.value = target.dy; this.panner.positionZ.value = target.dz;
    const dist = Math.hypot(target.dx, target.dy, target.dz);
    const interval = Math.max(0.12, Math.min(0.9, dist / 30));
    if (nowSec < this.nextPulse) return;
    this.nextPulse = nowSec + interval;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = target.kind === "danger" ? "square" : "sine";
    o.frequency.value = (target.kind === "danger" ? 180 : 520) * Math.pow(2, target.dy / 4);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(target.kind === "danger" ? 0.12 : 0.3, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g); g.connect(this.panner); o.start(t); o.stop(t + 0.15);
  }
}

/**
 * Ranks the device's speech voices (fallback only): Indian English natural voices first.
 * Ranking prefers Indian-locale "Natural/Neural" voices (e.g. Microsoft Edge: Neerja, Swara, Sapna),
 * then installed Indian voices (Windows: Heera, Ravi, Kalpana, Hemant), then any voice of that language.
 * Every spoken line is also captioned.
 */

export function scoreVoice(v: { name: string; lang: string; localService: boolean }, lang: Lang): number {
  const vl = v.lang.toLowerCase().replace("_", "-");
  let s: number;
  if (vl === LANG_BCP47[lang].toLowerCase()) s = 100;
  else if (vl.startsWith(lang + "-") || vl === lang) s = 50;
  else return -1;
  if (/natural|neural|premium|enhanced|wavenet/i.test(v.name)) s += 40;
  if (/neerja|prabhat|aarav|ananya|kavya|swara|madhur|sapna|gagan|heera|ravi|kalpana|hemant|rishi|lekha|veena|soumya|google/i.test(v.name)) s += 15;
  if (/online/i.test(v.name)) s += 5;
  return s;
}

export interface NarrationItem { texts: string[]; resolve: () => void; }
const BASE = import.meta.env.BASE_URL;

/**
 * Narrator: plays pre-recorded voice clips (AI4Bharat Indic Parler-TTS, Indian English speaker)
 * from /voice/<lang>/<key>.mp3, one after another — sentences are never cut in half.
 * Fallback for a line without a clip: the browser voice, but ONLY if one exists for that exact
 * language; otherwise the line is captioned and not read in a wrong-language voice.
 */
export class Narrator {
  enabled = true;
  rate = 1;
  pitch = 1;
  volume = 1;
  lang: Lang = "en";
  preferred = "";
  onSpeak: (text: string) => void = () => {};
  onBusy: (busy: boolean) => void = () => {};
  /** The line being spoken right now (so the microphone can ignore the narrator). */
  current = "";
  /** Lines spoken in the last few seconds, newest last. */
  private said: { text: string; end: number }[] = [];
  recent(withinMs = 5000, now = performance.now()) { return [...this.said.filter((s) => now - s.end < withinMs).map((s) => s.text), ...(this.current ? [this.current] : [])]; }
  get busy() { return this.playing; }
  voices: SpeechSynthesisVoice[] = [];
  private pack: Record<string, Set<string>> = {};
  private queue: NarrationItem[] = [];
  private playing = false;
  private audio?: HTMLAudioElement;
  private stopToken = 0;
  private endLine: () => void = () => {};
  packReady: Promise<void>;
  /** What played the last line — "clip" (recorded), "tts" (browser voice), "caption" (no matching voice). */
  lastSource: "clip" | "tts" | "caption" | "" = "";

  constructor() {
    if ("speechSynthesis" in window) {
      const load = () => { this.voices = speechSynthesis.getVoices(); };
      load();
      speechSynthesis.addEventListener?.("voiceschanged", load);
    }
    this.packReady = fetch(`${BASE}voice/manifest.json`).then((r) => (r.ok ? r.json() : {})).then((m: Record<string, string[]>) => {
      for (const [l, keys] of Object.entries(m)) this.pack[l] = new Set(keys);
    }).catch(() => {});
  }

  /** True when every spoken line of this language has a recorded clip. */
  hasPack(lang: Lang = this.lang) { return (this.pack[lang]?.size ?? 0) > 0; }
  hasClip(text: string, lang: Lang = this.lang) { return this.pack[lang]?.has(voiceKey(lang, text)) ?? false; }
  candidates(lang: Lang = this.lang) {
    return this.voices.map((v) => ({ v, s: scoreVoice(v, lang) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.v);
  }
  voice(lang: Lang = this.lang) { const c = this.candidates(lang); return c.find((v) => v.name === this.preferred) ?? c[0]; }
  hasVoice(lang: Lang = this.lang) { return this.hasPack(lang) || this.candidates(lang).length > 0; }

  /** Stop speaking now and drop anything queued. */
  stop() {
    this.stopToken++;
    this.queue.splice(0).forEach((q) => q.resolve());
    if (this.audio) { this.audio.pause(); this.audio = undefined; }
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    this.playing = false; this.noteEnd();
    this.endLine(); this.endLine = () => {};
    this.onBusy(false);
  }
  private noteEnd() { if (this.current) this.said = [...this.said.slice(-5), { text: this.current, end: performance.now() }]; this.current = ""; }

  /**
   * Speak one line or a sequence of lines (each a {en, hi, kn} record, or a plain string).
   * interrupt=true replaces what is being said; false queues after it (max 2 waiting).
   */
  say(input: Record<Lang, string> | Record<Lang, string>[] | string, interrupt = true): Promise<void> {
    const arr = Array.isArray(input) ? input : [input];
    const texts = arr.map((x) => (typeof x === "string" ? x : x[this.lang] ?? x.en));
    this.onSpeak(texts.join(" "));
    if (!this.enabled) return Promise.resolve();
    if (interrupt) this.stop();
    else if (this.queue.length >= 2) return Promise.resolve();   // never pile up chatter
    return new Promise((resolve) => { this.queue.push({ texts, resolve }); this.pump(); });
  }

  private async pump() {
    if (this.playing) return;
    const item = this.queue.shift();
    if (!item) { this.onBusy(false); return; }
    this.playing = true; this.onBusy(true);
    const token = this.stopToken;
    for (const t of item.texts) {
      if (token !== this.stopToken) break;
      await this.speakOne(t);
      if (token !== this.stopToken) break;
      this.noteEnd();
      await new Promise((r) => setTimeout(r, 120));
    }
    item.resolve();
    if (token === this.stopToken) { this.playing = false; this.pump(); }
  }

  private speakOne(text: string): Promise<void> {
    const lang = this.lang;
    this.current = text;
    if (this.hasClip(text, lang)) {
      this.lastSource = "clip";
      return new Promise((res) => {
        const a = new Audio(`${BASE}voice/${lang}/${voiceKey(lang, text)}.mp3`);
        a.volume = Math.max(0, Math.min(1, this.volume));
        a.playbackRate = this.rate;
        this.audio = a;
        const done = () => { clearTimeout(t); res(); };
        const t = setTimeout(done, 30000); this.endLine = done;
        const token = this.stopToken, other = () => { if (token === this.stopToken) this.tts(text).then(done); else done(); };
        a.onended = done; a.onerror = other;
        a.play().catch(other);
      });
    }
    return this.tts(text);
  }

  /** Browser voice — only for the exact language, so a line is never read in the wrong accent. */
  private tts(text: string): Promise<void> {
    if (!("speechSynthesis" in window)) return Promise.resolve();
    const v = this.voice(this.lang);
    // Exact language only: a mismatched voice spells out symbols ("exclamation point") — never allow that.
    if (!v || !v.lang.toLowerCase().replace("_", "-").startsWith(this.lang + "-")) { this.lastSource = "caption"; return Promise.resolve(); }
    this.lastSource = "tts";
    const clean = text.replace(/[—–·→←×…"“”'‘’()[\]{}*#_~|<>\/\\]/g, " ").replace(/!+/g, ".").replace(/\s+/g, " ").trim();
    if (!clean) return Promise.resolve();
    return new Promise((res) => {
      const u = new SpeechSynthesisUtterance(clean);
      u.voice = v; u.lang = v.lang; u.rate = this.rate * 0.95; u.pitch = this.pitch; u.volume = this.volume;
      const done = () => { clearTimeout(t); res(); };
      const t = setTimeout(done, Math.min(15000, 1500 + text.length * 90)); this.endLine = done;
      u.onend = done; u.onerror = done;
      speechSynthesis.speak(u);
    });
  }
}
