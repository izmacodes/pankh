/** Real Ability Discovery results of the players on this device (never sent anywhere). */
import type { ControlMapping, DiscoveryResult } from "../adapt/abilityDiscovery";
import type { SignalName } from "../adapt/signals";
import { keyFor, players, updatePlayer, type LocalPlayer } from "./profiles";

export interface DiscoveryRecord { at: number; mapping: ControlMapping; top: { name: SignalName; score: number; usable: boolean }[]; }
const KEY = "pankh.discoveries.v1";

export function discoveriesOf(id: string): DiscoveryRecord[] { try { return JSON.parse(localStorage.getItem(keyFor(KEY, id)) ?? "[]"); } catch { return []; } }
export function saveDiscovery(id: string, res: DiscoveryResult, at = Date.now()) {
  const top = [...res.scores].sort((a, b) => b.score - a.score).slice(0, 5).map((s) => ({ name: s.name, score: s.score, usable: s.usable }));
  localStorage.setItem(keyFor(KEY, id), JSON.stringify([{ at, mapping: res.mapping, top }, ...discoveriesOf(id)].slice(0, 20)));
}
/** Cards of the players who agreed to be shown; newest discovery first. */
export function bodyCards(): { player: LocalPlayer; history: DiscoveryRecord[] }[] {
  return players().filter((p) => p.showCard).map((player) => ({ player, history: discoveriesOf(player.id) })).filter((c) => c.history.length).sort((a, b) => b.history[0].at - a.history[0].at);
}
export const removeCard = (id: string) => updatePlayer(id, { showCard: false });
