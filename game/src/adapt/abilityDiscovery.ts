/**
 * ABILITY DISCOVERY — "the game that learns your body".
 *
 * A warm-up of 8 prompts, under a minute (longer at the relaxed pace). Each prompt = relax → move → relax → move:
 * the move is named at the start of the move phase, so nobody starts early and spoils the resting
 * measurement. For two-way prompts the 1st move is LEFT/UP and the 2nd is RIGHT/DOWN. All 14 signals
 * are recorded during every prompt, so the player may succeed with a movement we did not ask for.
 *
 * People react at different times and hold for different lengths, so each move is measured on its
 * strongest steady 0.35 s, not on the whole phase. For every signal and prompt:
 *   controllability F = (μmove − μrest)² / (σ²move + σ²rest)          (Fisher ratio, per repetition)
 *   repeatability   R = 1 − ||A1| − |A2|| / max(|A1|, |A2|)          (A = signed amplitude)
 *   onset factor      = time from 20% to 80% of the peak (slow, effortful movements are penalised)
 *   score             = log(1 + F) · R · onset · everyday factor (smiles and wandering eyes count less)
 * Independence = |Pearson correlation| over the whole session (< 0.5 required between roles).
 *
 * Greedy assignment: steer-X ← best left/right signal (or a left/right pair of one-way signals);
 * action ← best remaining discrete signal; steer-Y ← best remaining independent signal that is not a left/right move.
 * Graceful degradation: 3 roles → full 3D, 2 → 2D lanes (auto altitude), 1 → one-signal scanning.
 */
import { SIGNALS, SIGNAL_META, type SignalFrame, type SignalName } from "./signals";

export interface Prompt {
  id: string;
  icon: string;
  move: [string, string];   // instruction for move 1 and move 2
  twoWay: boolean;
  axis: "x" | "y" | "action";
  expects: SignalName[];
}

export const PROMPTS: Prompt[] = [
  { id: "turn",   icon: "↔", move: ["Turn your head left", "Now turn right"], twoWay: true, axis: "x", expects: ["headYaw"] },
  { id: "eyes",   icon: "◐◑", move: ["Eyes only: look left", "Eyes only: look right"], twoWay: true, axis: "x", expects: ["gazeH"] },
  { id: "nod",    icon: "↕", move: ["Look up", "Now look down"], twoWay: true, axis: "y", expects: ["headPitch"] },
  { id: "brows",  icon: "⌒", move: ["Raise your eyebrows", "Once more — eyebrows up"], twoWay: false, axis: "action", expects: ["browUp", "browOuterL", "browOuterR"] },
  { id: "mouth",  icon: "○", move: ["Open your mouth", "Open it again"], twoWay: false, axis: "action", expects: ["jawOpen"] },
  { id: "smile",  icon: "◡", move: ["Give a big smile", "Smile again"], twoWay: false, axis: "action", expects: ["smileL", "smileR"] },
  { id: "side",   icon: "⇆", move: ["Move your mouth to the left", "Now to the right"], twoWay: true, axis: "x", expects: ["mouthShift"] },
  { id: "blink",  icon: "◡◡", move: ["Close your eyes and hold", "Close them once more"], twoWay: false, axis: "action", expects: ["blinkL", "blinkR"] },
];

/** "Relax" during the rest phase; the move is named when the move phase starts. */
export type Pace = "standard" | "relaxed";
export const PACES: Record<Pace, { rest: number; move: number }> = {
  standard: { rest: 900, move: 2600 },
  relaxed: { rest: 1400, move: 3800 },   // for players who need more time to start a movement
};
export const PHASE_MS = PACES.standard;
export const PROMPT_MS = 2 * (PHASE_MS.rest + PHASE_MS.move);
/** The end of each rest phase is the resting measurement (the start may still be the way back). */
const REST_FROM = 0.45;
const PLATEAU_MS = 350;

/** Minimum meaningful amplitude per signal (units: degrees for head, 0..1 for blendshapes). */
export const MIN_AMP: Record<SignalName, number> = {
  headYaw: 4, headPitch: 4, headRoll: 4,
  browUp: 0.1, browOuterL: 0.1, browOuterR: 0.1,
  jawOpen: 0.12, mouthShift: 0.08, smileL: 0.12, smileR: 0.12,
  cheekPuff: 0.1, gazeH: 0.1, blinkL: 0.25, blinkR: 0.25,
};

export type PhaseKind = "rest" | "move";
export interface PhaseInfo { prompt: number; rep: 0 | 1; kind: PhaseKind; progress: number; elapsedInPhase: number; done: boolean; totalProgress: number; }

interface Sample { t: number; v: number[]; }

export interface SignalScore {
  name: SignalName;
  F: number; R: number; onset: number; score: number;
  a1: number; a2: number;
  restMu: number; restSd: number;
  twoWay: boolean;
  bestPrompt: string;
  usable: boolean;
}

export type AxisBinding =
  | { kind: "bidir"; signal: SignalName; restMu: number; amp: number; sign: 1 | -1; /** reach below / above rest, measured per direction */ ampLo?: number; ampHi?: number; restSd?: number }
  | { kind: "pair"; pos: SignalName; neg: SignalName; restPos: number; ampPos: number; restNeg: number; ampNeg: number }
  | { kind: "unidir"; signal: SignalName; restMu: number; amp: number };

export interface ActionBinding { signal: SignalName; restMu: number; restSd: number; amp: number; holdMs: number; /** long blink: both eyes must close */ both?: boolean; }

export type ControlMode = "full3d" | "lanes2d" | "scan" | "none";

/** Player's own adjustments ("Fine-tune"); absent = exactly what discovery measured. */
export interface AxisTune { gain?: number; dead?: number; }
export interface ControlTune { x?: AxisTune; y?: AxisTune; action?: { holdMs?: number; level?: number }; }

export interface ControlMapping {
  tune?: ControlTune;
  mode: ControlMode;
  x?: AxisBinding;
  y?: AxisBinding;
  action?: ActionBinding;
  source: "discovery" | "manual";
  createdAt: number;
}

export interface DiscoveryResult {
  scores: SignalScore[];
  correlations: Record<string, number>;
  mapping: ControlMapping;
  durationMs: number;
  samples: number;
}

const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const variance = (a: number[], m = mean(a)) => (a.length ? a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length : 0);

export function pearson(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 3) return 0;
  const ma = mean(a.slice(0, n)), mb = mean(b.slice(0, n));
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { const da = a[i] - ma, db = b[i] - mb; sab += da * db; saa += da * da; sbb += db * db; }
  return saa < 1e-12 || sbb < 1e-12 ? 0 : sab / Math.sqrt(saa * sbb);
}

export function phaseAt(elapsedMs: number, prompts = PROMPTS.length, pace: Pace = "standard"): PhaseInfo {
  const P = PACES[pace], promptMs = 2 * (P.rest + P.move);
  const total = prompts * promptMs;
  if (elapsedMs >= total) return { prompt: prompts - 1, rep: 1, kind: "move", progress: 1, elapsedInPhase: P.move, done: true, totalProgress: 1 };
  const prompt = Math.floor(elapsedMs / promptMs);
  let t = elapsedMs - prompt * promptMs;
  const segs: [PhaseKind, 0 | 1, number][] = [["rest", 0, P.rest], ["move", 0, P.move], ["rest", 1, P.rest], ["move", 1, P.move]];
  for (const [kind, rep, dur] of segs) {
    if (t < dur) return { prompt, rep, kind, progress: t / dur, elapsedInPhase: t, done: false, totalProgress: elapsedMs / total };
    t -= dur;
  }
  return { prompt, rep: 1, kind: "move", progress: 1, elapsedInPhase: P.move, done: false, totalProgress: elapsedMs / total };
}

export class AbilityDiscovery {
  /** samples[prompt][rep][kind] */
  private samples: Sample[][][][] = PROMPTS.map(() => [[[], []], [[], []]]);
  private timeline: number[][] = SIGNALS.map(() => []);
  private startMs: number | null = null;
  private lastMs = 0;
  readonly prompts = PROMPTS;
  faceFrames = 0;
  lostFrames = 0;
  constructor(public pace: Pace = "standard") {}

  start(nowMs: number) { this.startMs = nowMs; }
  get started() { return this.startMs !== null; }

  phase(nowMs: number): PhaseInfo { return phaseAt(this.startMs === null ? 0 : nowMs - this.startMs, this.prompts.length, this.pace); }

  /** Count frames where the face was missing (quality check: lighting / position). */
  noFace(nowMs: number) { if (this.startMs !== null && !this.phase(nowMs).done) this.lostFrames++; }
  get faceRatio() { const n = this.faceFrames + this.lostFrames; return n ? this.faceFrames / n : 1; }

  push(frame: SignalFrame, nowMs: number) {
    if (this.startMs === null) return;
    const ph = this.phase(nowMs);
    if (ph.done) return;
    this.lastMs = nowMs;
    this.faceFrames++;
    const v = SIGNALS.map((s) => frame[s] ?? 0);
    SIGNALS.forEach((_, i) => this.timeline[i].push(v[i]));
    // A move that started late runs into the next relax phase: its first part still belongs to the move.
    const n = ph.prompt * 2 + ph.rep;
    if (ph.kind === "rest" && n > 0 && ph.elapsedInPhase < PACES[this.pace].rest * REST_FROM) this.samples[(n - 1) >> 1][(n - 1) % 2][1].push({ t: PACES[this.pace].move + ph.elapsedInPhase, v });
    else this.samples[ph.prompt][ph.rep][ph.kind === "rest" ? 0 : 1].push({ t: ph.elapsedInPhase, v });
  }

  /** Feed a whole synthetic/recorded session (used by tests and the demo "simulate" mode). */
  static fromGenerator(gen: (signal: SignalName, ph: PhaseInfo, prompt: Prompt) => number, hz = 30): AbilityDiscovery {
    const d = new AbilityDiscovery();
    d.start(0);
    const total = PROMPTS.length * PROMPT_MS;
    for (let t = 0; t < total; t += 1000 / hz) {
      const ph = phaseAt(t);
      const f: SignalFrame = {};
      for (const s of SIGNALS) f[s] = gen(s, ph, PROMPTS[ph.prompt]);
      d.push(f, t);
    }
    return d;
  }

  analyse(): DiscoveryResult {
    const scores: SignalScore[] = SIGNALS.map((name, si) => this.scoreSignal(name, si));
    const correlations: Record<string, number> = {};
    for (let i = 0; i < SIGNALS.length; i++)
      for (let j = i + 1; j < SIGNALS.length; j++)
        correlations[`${SIGNALS[i]}|${SIGNALS[j]}`] = pearson(this.timeline[i], this.timeline[j]);
    const mapping = assignControls(scores, correlations);
    return { scores, correlations, mapping, durationMs: this.startMs === null ? 0 : this.lastMs - this.startMs, samples: this.timeline[0].length };
  }

  private scoreSignal(name: SignalName, si: number): SignalScore {
    const minAmp = MIN_AMP[name];
    const eps = (minAmp * minAmp) * 0.02;
    const restFrom = PACES[this.pace].rest * REST_FROM;
    const rests = this.samples.map((p) => p.flatMap((r) => r[0].filter((s) => s.t >= restFrom).map((s) => s.v[si])));
    // Typical resting value and noise: medians, so one fidget does not count.
    const restMu = median(rests.map(median).filter((_, i) => rests[i].length)), restSd = Math.sqrt(median(rests.filter((r) => r.length > 2).map((r) => variance(r))));
    let best: SignalScore | null = null;

    this.prompts.forEach((prompt, pi) => {
      if (rests[pi].length < 3) return;
      const reps = [0, 1].map((rep) => plateau(this.samples[pi][rep][1], si, restMu));
      if (!reps[0] || !reps[1]) return;
      const a1 = reps[0].A, a2 = reps[1].A, vRest = variance(rests[pi]);
      const bothBig = Math.abs(a1) >= minAmp && Math.abs(a2) >= minAmp;
      const opposite = Math.sign(a1) !== Math.sign(a2);
      const twoWay = prompt.twoWay && opposite && bothBig;
      if (!prompt.twoWay && opposite) return;            // one-way prompt must move the same direction twice
      if (prompt.twoWay && !opposite && SIGNAL_META[name].bidir) return; // two-way signal must reverse
      const F = [reps[0], reps[1]].reduce((n, r) => n + (r.A * r.A) / (r.v + vRest + eps), 0) / 2;
      const m1 = Math.abs(a1), m2 = Math.abs(a2);
      const R = Math.max(0, 1 - Math.abs(m1 - m2) / Math.max(m1, m2, 1e-9));
      // A movement that takes up to 0.5 s is full score; slower is penalised gently (never below 0.4).
      const onset = Math.min(1, Math.max(0.4, 1 - Math.max(0, (reps[0].rise + reps[1].rise) / 2 - 0.5) / 1.5));
      const usable = bothBig && F >= 3 && R >= 0.3;
      const score = usable ? Math.log1p(F) * R * onset * (EVERYDAY[name] ?? 1) : 0;
      const cand: SignalScore = { name, F, R, onset, score, a1, a2, restMu, restSd, twoWay, bestPrompt: prompt.id, usable };
      if (!best || cand.score > best.score || (best.score === 0 && cand.F > best.F)) best = cand;
    });
    return best ?? { name, F: 0, R: 0, onset: 0, score: 0, a1: 0, a2: 0, restMu, restSd, twoWay: false, bestPrompt: "-", usable: false };
  }
}

/** Movements people also make without meaning to (smiling, talking, looking around) are chosen last. */
const EVERYDAY: Partial<Record<SignalName, number>> = { smileL: 0.6, smileR: 0.6, jawOpen: 0.85, gazeH: 0.6, headRoll: 0.85, mouthShift: 0.7 };
function median(a: number[]): number { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

/** The strongest steady stretch of one move: mean distance from rest, its variance, and how fast it was reached (s). */
function plateau(move: Sample[], si: number, rest: number): { A: number; v: number; rise: number } | null {
  let top: { A: number; v: number } | null = null;
  for (let i = 0, j = 0; i < move.length; i++) {
    while (j < move.length && move[j].t - move[i].t < PLATEAU_MS) j++;
    if (j - i < 3 || (j === move.length && move[j - 1].t - move[i].t < PLATEAU_MS * 0.7)) break;
    const w = move.slice(i, j).map((s) => s.v[si]), m = mean(w);
    if (!top || Math.abs(m - rest) > Math.abs(top.A)) top = { A: m - rest, v: variance(w, m) };
  }
  if (!top) return null;
  const s = Math.sign(top.A), first = (k: number) => move.find((x) => s * (x.v[si] - rest) >= k * Math.abs(top!.A))?.t ?? 0;
  return { ...top, rise: Math.max(0, first(0.8) - first(0.2)) / 1000 };
}

export function corrOf(correlations: Record<string, number>, a: SignalName, b: SignalName): number {
  if (a === b) return 1;
  return correlations[`${a}|${b}`] ?? correlations[`${b}|${a}`] ?? 0;
}

/** Movement below / above rest for a two-way signal. */
const reach = (s: SignalScore) => (s.a1 < 0 ? { ampLo: Math.abs(s.a1), ampHi: Math.abs(s.a2) } : { ampLo: Math.abs(s.a2), ampHi: Math.abs(s.a1) });

/** Longer than a natural blink, and longer than the mouth stays open in a spoken syllable. */
const actionHold = (s: SignalName, blinkMs: number) => (s.startsWith("blink") ? blinkMs : s === "jawOpen" || s.startsWith("smile") ? 450 : 350);

const PAIRS: [SignalName, SignalName][] = [["browOuterL", "browOuterR"], ["smileL", "smileR"]];

export function assignControls(scores: SignalScore[], corr: Record<string, number>, holdMs = 400): ControlMapping {
  const usable = scores.filter((s) => s.usable).sort((a, b) => b.score - a.score);
  const used = new Set<SignalName>();
  const indep = (s: SignalName) => [...used].every((u) => Math.abs(corrOf(corr, s, u)) < 0.5);
  const mapping: ControlMapping = { mode: "none", source: "discovery", createdAt: Date.now() };

  // 1) steer-X: best two-way signal…
  const sideways = (s: SignalScore) => PROMPTS.find((p) => p.id === s.bestPrompt)?.axis === "x";
  const bi = usable.find((s) => s.twoWay && sideways(s)) ?? usable.find((s) => s.twoWay);
  if (bi) {
    mapping.x = { kind: "bidir", signal: bi.name, restMu: bi.restMu, restSd: bi.restSd, amp: (Math.abs(bi.a1) + Math.abs(bi.a2)) / 2, sign: bi.a1 < 0 ? 1 : -1, ...reach(bi) };
    used.add(bi.name);
  } else {
    // …or a left/right pair of one-way signals (e.g. left brow vs right brow).
    for (const [p, n] of PAIRS) {
      const sp = usable.find((s) => s.name === p), sn = usable.find((s) => s.name === n);
      if (sp && sn && Math.abs(corrOf(corr, p, n)) < 0.5) {
        mapping.x = { kind: "pair", pos: p, neg: n, restPos: sp.restMu, ampPos: Math.abs(sp.a1), restNeg: sn.restMu, ampNeg: Math.abs(sn.a1) };
        used.add(p); used.add(n);
        break;
      }
    }
  }

  // 2) action: best remaining discrete signal, independent of steering.
  //    If height needs a one-way signal too, leave one free for it.
  const heightTwoWay = (s: SignalScore) => s.twoWay && !sideways(s) && !used.has(s.name) && indep(s.name);
  const acts = usable.filter((s) => !used.has(s.name) && !s.twoWay && SIGNAL_META[s.name].discrete && indep(s.name));
  const leavesHeight = (a: SignalScore) => usable.some((s) => s.name !== a.name && !used.has(s.name) && !s.twoWay && !s.name.startsWith("blink") && Math.abs(corrOf(corr, s.name, a.name)) < 0.5 && indep(s.name));
  const act = (mapping.x && !usable.some(heightTwoWay) ? acts.find(leavesHeight) : undefined) ?? acts[0];
  if (act) {
    mapping.action = { signal: act.name, restMu: act.restMu, restSd: act.restSd, amp: (Math.abs(act.a1) + Math.abs(act.a2)) / 2, holdMs: actionHold(act.name, holdMs) };
    used.add(act.name);
    const other = act.name === "blinkL" ? "blinkR" : act.name === "blinkR" ? "blinkL" : null;
    if (other) {
      used.add(other);
      const o = usable.find((s) => s.name === other && !s.twoWay);
      if (o) { mapping.action.both = true; mapping.action.restMu = Math.max(act.restMu, o.restMu); mapping.action.amp = (mapping.action.amp + (Math.abs(o.a1) + Math.abs(o.a2)) / 2) / 2; }
    }
  }

  // 3) steer-Y: best remaining independent signal (two-way preferred, one-way = "hold to climb").
  if (mapping.x) {
    const yBi = usable.find(heightTwoWay);
    const yUni = usable.find((s) => !used.has(s.name) && !s.twoWay && indep(s.name) && !s.name.startsWith("blink"));
    const y = yBi ?? yUni;
    if (y) {
      mapping.y = y.twoWay
        ? { kind: "bidir", signal: y.name, restMu: y.restMu, restSd: y.restSd, amp: (Math.abs(y.a1) + Math.abs(y.a2)) / 2, sign: y.a1 > 0 ? 1 : -1, ...reach(y) }
        : { kind: "unidir", signal: y.name, restMu: y.restMu, amp: (Math.abs(y.a1) + Math.abs(y.a2)) / 2 };
      used.add(y.name);
    }
  }

  if (mapping.x && mapping.y && mapping.action) mapping.mode = "full3d";
  else if (mapping.x) { mapping.mode = "lanes2d"; delete mapping.y; }
  else {
    // One-signal scanning: the single best discrete signal selects the highlighted lane.
    const one = mapping.action ?? (usable[0] && { signal: usable[0].name, restMu: usable[0].restMu, restSd: usable[0].restSd, amp: Math.abs(usable[0].a1), holdMs: actionHold(usable[0].name, holdMs) });
    if (one) { mapping.action = one; mapping.mode = "scan"; delete mapping.y; }
  }
  return mapping;
}

/** Rows for the "Your Controls" card. `t` translates a fixed phrase or a signal name (identity = English). */
export function describeMapping(m: ControlMapping, t: (key: string, signal?: boolean) => string = (k, sig) => (sig ? SIGNAL_META[k as SignalName].label : k)): { role: string; how: string }[] {
  const rows: { role: string; how: string }[] = [];
  const sg = (n: SignalName) => t(n, true);
  const axisName = (a: AxisBinding) => a.kind === "pair" ? `${sg(a.neg)} ↔ ${sg(a.pos)}` : sg(a.signal);
  if (m.mode === "scan") {
    rows.push({ role: t("Steer"), how: t("Lanes light up in turn") });
    if (m.action) rows.push({ role: t("Choose lane"), how: sg(m.action.signal) });
    rows.push({ role: t("Boost"), how: t("Automatic") });
    return rows;
  }
  if (m.x) rows.push({ role: t("Steer ←→"), how: axisName(m.x) });
  rows.push({ role: t("Height"), how: m.y ? axisName(m.y) + (m.y.kind === "unidir" ? t(" (hold to climb)") : "") : t("Automatic") });
  rows.push({ role: t("Boost"), how: m.action ? sg(m.action.signal) : t("Automatic") });
  return rows;
}

export const MODE_LABEL: Record<ControlMode, string> = {
  full3d: "Full 3D flight", lanes2d: "2D lanes · auto height", scan: "One-signal scanning", none: "No reliable face signal",
};
