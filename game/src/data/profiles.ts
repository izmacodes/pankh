/**
 * The people who play on this device. Each has their own controls, settings, stickers and history.
 * The first player uses the original storage keys, so nobody's saved data is lost.
 */
export interface LocalPlayer { id: string; name: string; createdAt: number; /** consent to show a card on "Same game, different bodies" */ showCard?: boolean; }
interface Store { active: string; list: LocalPlayer[]; }
const KEY = "pankh.profiles.v1";
export const CLEAN_NAME = /[^\w\- .]/g;

function read(): Store {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (s?.list?.length) return s; } catch { /* */ }
  let name = "";
  try { name = JSON.parse(localStorage.getItem("pankh.player.v1") ?? "null")?.handle ?? ""; } catch { /* */ }
  const s: Store = { active: "p1", list: [{ id: "p1", name: name || `Kite-${Math.floor(1000 + Math.random() * 9000)}`, createdAt: Date.now() }] };
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
}
const write = (s: Store) => localStorage.setItem(KEY, JSON.stringify(s));

export const players = () => read().list;
export const activePlayer = (): LocalPlayer => { const s = read(); return s.list.find((p) => p.id === s.active) ?? s.list[0]; };
export const playerById = (id: string) => read().list.find((p) => p.id === id);
export function addPlayer(name: string): LocalPlayer {
  const s = read();
  const p = { id: "p" + Date.now().toString(36), name: name.replace(CLEAN_NAME, "").trim().slice(0, 24) || `Player ${s.list.length + 1}`, createdAt: Date.now() };
  s.list.push(p); write(s);
  return p;
}
export function setActive(id: string) { const s = read(); if (s.list.some((p) => p.id === id)) { s.active = id; write(s); } }
export function updatePlayer(id: string, patch: Partial<LocalPlayer>) { const s = read(); const p = s.list.find((x) => x.id === id); if (p) { Object.assign(p, patch); write(s); } }

/** localStorage key for the active (or a given) player. */
export const keyFor = (base: string, id = activePlayer().id) => (id === "p1" ? base : `${base}@${id}`);
