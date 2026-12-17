/** Accessibility + gameplay settings, persisted locally and synced to the player profile. */
import type { ControlMapping, Pace } from "../adapt/abilityDiscovery";
import type { Lang } from "../i18n";
import { keyFor } from "../data/profiles";

export type Channel = "face" | "head" | "eyes" | "voice" | "switch" | "keys" | "audio" | "coop";

export interface Settings {
  channel: Channel;
  mapping: ControlMapping | null;                                  // controls of the current face channel
  mappings: Partial<Record<"face" | "head" | "eyes", ControlMapping>>;   // each face channel keeps its own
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
  restSuggestions: boolean; // suggest a pause or a new warm-up when the control signal weakens
  glow: boolean;
  engineUrl: string;
  preferEdge: boolean;
  coopP1: "face" | "keys" | "gamepad";
  coopNames: [string, string];
  coopP2: "keys" | "gamepad" | "switch" | "voice";
  lang: Lang;               // narration language (English)
  voiceName: string;        // "" = best Indian voice automatically
  voiceRate: number;
  pace: Pace;               // Ability Discovery pace
  birdPalette: number;
  birdName: string;
  graphics: "auto" | "high" | "low";
  faceMenus: boolean;       // the player's face moves the menu highlight (camera stays on in menus)
  switchKey: string;        // "" = anything · "key:KeyJ" · "mouse:0" · "pad:3"
  shake: boolean;           // camera shake on a bump
  ghosts: boolean;          // best flight / other players fly along
  voiceMode: "always" | "ptt" | "wake";
  showNumbers: boolean;
  lastLevel: number;        // index of the last sky flown ("Continue")
  unlockAll: boolean;
  demoBodies: boolean;      // show the simulated examples on "Same game, different bodies"
  voiceControl: boolean;    // say button names / next / select / back, and game commands
}

export const DEFAULTS: Settings = {
  channel: "keys", mapping: null, mappings: {}, speed: 1, assist: 1, ddaLocked: false,
  contrast: false, colorSafe: false, textScale: 1, reducedMotion: typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches,
  photosafe: true, captions: true, narration: true, audioFirst: false, beacons: false,
  volume: 0.8, music: 0.5, blinkMs: 400, scanMs: 1200, scanMenus: false, restSuggestions: true,
  glow: true, engineUrl: "http://127.0.0.1:8765", preferEdge: true, coopP1: "keys", coopNames: ["Player 1", "Player 2"], coopP2: "keys",
  lang: "en", voiceName: "", voiceRate: 1, pace: "standard", birdPalette: 0, birdName: "Pankh", graphics: "auto", voiceControl: false,
  faceMenus: false, switchKey: "", shake: true, ghosts: true, voiceMode: "always", showNumbers: false, lastLevel: -1, unlockAll: false, demoBodies: false,
};

const KEY = "pankh.settings.v1";

/** Settings of the active player, or of another player on this device. */
export function loadSettings(id?: string): Settings {
  let s: Settings;
  try { s = { ...DEFAULTS, mappings: {}, ...JSON.parse(localStorage.getItem(keyFor(KEY, id)) ?? "{}") }; } catch { s = { ...DEFAULTS, mappings: {} }; }
  // Older versions kept one shared mapping: file it under the channel it was made for.
  if (s.mapping && !Object.keys(s.mappings).length) s.mappings = { [s.mapping.source === "discovery" ? "face" : s.channel === "eyes" ? "eyes" : s.channel === "head" ? "head" : "face"]: s.mapping };
  if (s.channel === "coop") s.channel = "keys";      // older versions kept co-op as the saved channel
  return s;
}
/** Switch channel and load the controls that belong to it. */
export function useChannel(s: Settings, ch: Channel) {
  s.channel = ch;
  if (ch === "face" || ch === "head" || ch === "eyes") s.mapping = s.mappings[ch] ?? null;
  else if (ch === "coop") s.mapping = s.mappings.face ?? s.mappings.head ?? null;
}
export function saveSettings(s: Settings) { localStorage.setItem(keyFor(KEY), JSON.stringify(s)); }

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
