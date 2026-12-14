import { LANG_BCP47, type Lang } from "../i18n";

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
    this.onCaption(`♪ chime — diya collected${combo > 2 ? ` ×${combo}` : ""}`, "good");
  }
  ring(boosted: boolean) { this.noiseBurst(0.5, 300, 2400, 0.35, 0.8); if (boosted) this.tone(SA * 3, 0.4, "triangle", 0.1); this.onCaption(boosted ? "whoosh — boosted ring bonus!" : "whoosh — wind ring", "good"); }
  free() { for (let i = 0; i < 4; i++) this.tone(1800 + i * 300, 0.12, "sine", 0.12, i * 0.09); this.onCaption("chirp chirp — a bird is free and joins your flock!", "good"); }
  hit() { this.tone(90, 0.4, "sawtooth", 0.25); this.noiseBurst(0.35, 600, 120, 0.4); this.onCaption("thud — hit a storm cloud", "bad"); }
  stringHit() { this.tone(220, 0.25, "square", 0.12); this.tone(160, 0.3, "square", 0.1, 0.08); this.onCaption("twang — tangled in a kite string", "bad"); }
  boost() { if (!this.ctx) return; const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime; o.type = "sawtooth"; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(720, t + 0.35); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4); const f = this.ctx.createBiquadFilter(); f.frequency.value = 1500; o.connect(f); f.connect(g); g.connect(this.sfxBus!); o.start(t); o.stop(t + 0.45); this.onCaption("swoosh — boost!", "info"); }
  thunder() { this.noiseBurst(2.2, 180, 40, 0.7, 0.5); this.onCaption("rumble — thunder", "info"); }
  gust(dir: number) { this.noiseBurst(1.0, 500, 900, 0.2, 0.6); this.onCaption(`wind gust pushing you ${dir > 0 ? "right" : "left"}`, "info"); }
  gate() { [0, 2, 4, 5, 7].forEach((k, i) => this.tone(SA * (SCALE[k] ?? 2), 0.7, "triangle", 0.14, i * 0.12)); this.onCaption("fanfare — lantern gate reached!", "good"); }
  warmupDone() { [0, 2, 4, 7].forEach((k, i) => this.tone(SA * (SCALE[k] ?? 2), 0.5, "sine", 0.12, i * 0.1)); this.onCaption("chime — warm-up complete", "good"); }
  fail() { [5, 3, 1, 0].forEach((k, i) => this.tone(SA * SCALE[k], 0.5, "triangle", 0.12, i * 0.18)); this.onCaption("soft tones — out of feathers", "bad"); }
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
 * Spoken narration in English, Hindi or Kannada with the most natural Indian voice the device has.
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

export class Narrator {
  enabled = true;
  rate = 0.95;
  pitch = 1.05;
  lang: Lang = "en";
  preferred = "";            // a voice name chosen in Settings ("" = automatic)
  onSpeak: (text: string) => void = () => {};
  voices: SpeechSynthesisVoice[] = [];
  constructor() {
    if (!("speechSynthesis" in window)) return;
    const load = () => { this.voices = speechSynthesis.getVoices(); };
    load();
    speechSynthesis.addEventListener?.("voiceschanged", load);
  }
  /** Voices available for a language, best first. */
  candidates(lang: Lang = this.lang) {
    return this.voices.map((v) => ({ v, s: scoreVoice(v, lang) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.v);
  }
  voice(lang: Lang = this.lang): SpeechSynthesisVoice | undefined {
    const c = this.candidates(lang);
    return c.find((v) => v.name === this.preferred) ?? c[0];
  }
  hasVoice(lang: Lang = this.lang) { return this.candidates(lang).length > 0; }

  /** Speaks (and captions) a line. Resolves when finished, or after a safety timeout. */
  say(text: string, interrupt = true): Promise<void> {
    this.onSpeak(text);
    if (!this.enabled || !("speechSynthesis" in window)) return Promise.resolve();
    if (interrupt) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = this.voice();
    if (v) u.voice = v;
    u.lang = v?.lang ?? LANG_BCP47[this.lang];
    u.rate = this.rate; u.pitch = this.pitch;
    return new Promise((res) => {
      const done = () => { clearTimeout(t); res(); };
      const t = setTimeout(done, Math.min(12000, 1500 + text.length * 90));
      u.onend = done; u.onerror = done;
      speechSynthesis.speak(u);
    });
  }
}
