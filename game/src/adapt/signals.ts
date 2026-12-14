/**
 * The ~14 face signals PANKH can measure. Every perception source (browser MediaPipe or the
 * OpenVINO Edge Engine) emits a SignalFrame with these names, so Ability Discovery, calibration
 * and mapping are identical no matter where inference runs.
 */
export const SIGNALS = [
  "headYaw", "headPitch", "headRoll",
  "browUp", "browOuterL", "browOuterR",
  "jawOpen", "mouthShift", "smileL", "smileR",
  "cheekPuff", "gazeH", "blinkL", "blinkR",
] as const;
export type SignalName = (typeof SIGNALS)[number];
export type SignalFrame = Partial<Record<SignalName, number>>;

export interface SignalMeta {
  label: string;        // shown on the "Your Controls" card
  verb: string;         // used in narration ("turn your head")
  bidir: boolean;       // naturally two-directional (can steer left AND right)
  discrete: boolean;    // good as an on/off action
}

export const SIGNAL_META: Record<SignalName, SignalMeta> = {
  headYaw:    { label: "Head turn",        verb: "turn your head",       bidir: true,  discrete: false },
  headPitch:  { label: "Head nod",         verb: "nod your head",        bidir: true,  discrete: false },
  headRoll:   { label: "Head tilt",        verb: "tilt your head",       bidir: true,  discrete: false },
  browUp:     { label: "Eyebrows",         verb: "raise your eyebrows",  bidir: false, discrete: true },
  browOuterL: { label: "Left eyebrow",     verb: "raise your left brow", bidir: false, discrete: true },
  browOuterR: { label: "Right eyebrow",    verb: "raise your right brow",bidir: false, discrete: true },
  jawOpen:    { label: "Mouth open",       verb: "open your mouth",      bidir: false, discrete: true },
  mouthShift: { label: "Mouth sideways",   verb: "move your mouth sideways", bidir: true, discrete: false },
  smileL:     { label: "Smile (left)",     verb: "smile",                bidir: false, discrete: true },
  smileR:     { label: "Smile (right)",    verb: "smile",                bidir: false, discrete: true },
  cheekPuff:  { label: "Cheek puff",       verb: "puff your cheeks",     bidir: false, discrete: true },
  gazeH:      { label: "Eyes left/right",  verb: "look left and right",  bidir: true,  discrete: false },
  blinkL:     { label: "Long blink (L)",   verb: "close your eyes",      bidir: false, discrete: true },
  blinkR:     { label: "Long blink",       verb: "close your eyes",      bidir: false, discrete: true },
};

/** Blendshape-category → signal conversion for MediaPipe results (scores 0..1). */
export function blendshapesToSignals(bs: Record<string, number>): SignalFrame {
  const g = (k: string) => bs[k] ?? 0;
  return {
    browUp: g("browInnerUp"),
    browOuterL: g("browOuterUpLeft"),
    browOuterR: g("browOuterUpRight"),
    jawOpen: g("jawOpen"),
    mouthShift: g("mouthLeft") - g("mouthRight"),
    smileL: g("mouthSmileLeft"),
    smileR: g("mouthSmileRight"),
    cheekPuff: g("cheekPuff"),
    // Positive = looking toward the image's left side.
    gazeH: (g("eyeLookOutLeft") + g("eyeLookInRight")) / 2 - (g("eyeLookInLeft") + g("eyeLookOutRight")) / 2,
    blinkL: g("eyeBlinkLeft"),
    blinkR: g("eyeBlinkRight"),
  };
}

/** Yaw/pitch/roll in degrees from a MediaPipe 4x4 facial transformation matrix (column-major). */
export function matrixToEuler(m: ArrayLike<number>): { yaw: number; pitch: number; roll: number } {
  // Rotation part, column-major: r00=m[0], r10=m[1], r20=m[2], r01=m[4], r11=m[5], r21=m[6], r02=m[8], r12=m[9], r22=m[10]
  const r20 = m[2], r21 = m[6], r22 = m[10], r10 = m[1], r00 = m[0];
  const pitch = Math.atan2(r21, r22);
  const yaw = Math.asin(Math.max(-1, Math.min(1, -r20)));
  const roll = Math.atan2(r10, r00);
  const d = 180 / Math.PI;
  return { yaw: yaw * d, pitch: pitch * d, roll: roll * d };
}
