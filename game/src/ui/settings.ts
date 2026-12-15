/** Accessibility + gameplay settings, persisted locally and synced to the player profile. */
import type { ControlMapping, Pace } from "../adapt/abilityDiscovery";
import type { Lang } from "../i18n";

export type Channel = "face" | "head" | "eyes" | "voice" | "switch" | "keys" | "audio" | "coop";

export interface Settings {
  channel: Channel;
  mapping: ControlMapping | null;
  speed: number;            // 0.5 .. 1.5
  assist: number;           // magnet 0 .. 2
  ddaLocked: boolean;
  contrast: boolean;
  colorSafe: boolean;
  textScale: number;        // 0.9 .. 1.6
  reducedMotion: boolean;
  photosafe: boolean;       // no flashing
  captions: boolean;
  narration: boolean;
  audioFirst: boolean;
  beacons: boolean;
  volume: number;
  music: number;
  blinkMs: number;          // 250 .. 900
  scanMs: number;           // 600 .. 3000
  scanMenus: boolean;
  restSuggestions: boolean; // experimental, off by default (enabled only after testing)
  glow: boolean;
  engineUrl: string;
  preferEdge: boolean;
  browserVoice: boolean;    // Web Speech API — may use an online service, so opt-in
  coopP2: "keys" | "gamepad" | "switch" | "voice";
  lang: Lang;               // narration language (English)
  voiceName: string;        // "" = best Indian voice automatically
  voiceRate: number;
  pace: Pace;               // Ability Discovery pace
  birdPalette: number;
  birdName: string;
  graphics: "auto" | "high" | "low";
  voiceControl: boolean;    // say button names / next / select / back, and game commands
}

export const DEFAULTS: Settings = {
  channel: "keys", mapping: null, speed: 1, assist: 1, ddaLocked: false,
  contrast: false, colorSafe: false, textScale: 1, reducedMotion: typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches,
  photosafe: true, captions: true, narration: true, audioFirst: false, beacons: false,
  volume: 0.8, music: 0.5, blinkMs: 400, scanMs: 1200, scanMenus: false, restSuggestions: false,
  glow: true, engineUrl: "http://127.0.0.1:8765", preferEdge: true, browserVoice: false, coopP2: "keys",
  lang: "en", voiceName: "", voiceRate: 1, pace: "standard", birdPalette: 0, birdName: "Pankh", graphics: "auto", voiceControl: false,
};

const KEY = "pankh.settings.v1";

export function loadSettings(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return { ...DEFAULTS }; }
}
export function saveSettings(s: Settings) { localStorage.setItem(KEY, JSON.stringify(s)); }

export function applyA11yClasses(s: Settings) {
  const r = document.documentElement;
  r.classList.toggle("contrast", s.contrast);
  r.classList.toggle("colorsafe", s.colorSafe);
  r.classList.toggle("reduced-motion", s.reducedMotion);
  r.classList.toggle("audio-first", s.audioFirst);
  r.style.setProperty("--text-scale", String(s.textScale));
}

export const CHANNEL_LABEL: Record<Channel, string> = {
  face: "Face (discovered)", head: "Head + blink", eyes: "Eyes only", voice: "Voice", switch: "One switch", keys: "Keyboard / gamepad", audio: "Audio-first", coop: "Kite & Charkhi co-op",
};
