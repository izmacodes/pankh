/**
 * Simulated warm-up recordings for the "Same game, different bodies" demo and for tests.
 * Synthetic signals (with sensor noise) are fed through the REAL Ability Discovery algorithm.
 */
import { AbilityDiscovery, type DiscoveryResult } from "./abilityDiscovery";
import type { SignalName } from "./signals";

export type Persona = { name: string; persona: string; abilities: Partial<Record<SignalName, number>>; respondsTo: Partial<Record<SignalName, string[]>> };
export const PERSONAS: Persona[] = [
  { name: "Arjun, 14", persona: "Cerebral palsy, limited hand control, good head control. Mouth open is reliable; blinks are not.",
    abilities: { headYaw: 16, headPitch: 11, jawOpen: 0.6, browUp: 0.25, smileL: 0.3, smileR: 0.3 },
    respondsTo: { headYaw: ["turn"], headPitch: ["nod"], jawOpen: ["mouth"], browUp: ["brows"], smileL: ["smile"], smileR: ["smile"] } },
  { name: "Neck held still", persona: "Cannot turn the head (e.g. spinal injury), but face muscles work: mouth sideways, eyebrows, cheeks, long blinks.",
    abilities: { mouthShift: 0.5, browUp: 0.55, browOuterL: 0.4, browOuterR: 0.4, cheekPuff: 0.6, blinkL: 0.85, blinkR: 0.85 },
    respondsTo: { mouthShift: ["side"], browUp: ["brows"], browOuterL: ["brows"], browOuterR: ["brows"], cheekPuff: ["cheeks"], blinkL: ["blink"], blinkR: ["blink"] } },
  { name: "One eyebrow", persona: "Very limited movement — only the left eyebrow lifts reliably.",
    abilities: { browOuterL: 0.5 }, respondsTo: { browOuterL: ["brows"] } },
];

function gauss() { return Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * Math.cos(2 * Math.PI * Math.random()); }
export function simulatePersona(p: Persona, seedNoise = 1): DiscoveryResult {
  return AbilityDiscovery.fromGenerator((sig, ph, prompt) => {
    const noise = (sig.startsWith("head") ? 0.7 : 0.015) * seedNoise * gauss();
    const amp = p.abilities[sig] ?? 0;
    const responds = (p.respondsTo[sig] ?? []).includes(prompt.id);
    if (!amp || !responds || ph.kind !== "move") return noise + (sig.startsWith("blink") ? 0.05 : 0);
    const ramp = Math.min(1, ph.elapsedInPhase / 300);
    const dir = prompt.twoWay ? (ph.rep === 0 ? -1 : 1) : 1;
    return noise + amp * dir * ramp + (sig.startsWith("blink") ? 0.05 : 0);
  }).analyse();
}

