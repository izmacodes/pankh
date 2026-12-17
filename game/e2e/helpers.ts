import { expect, type Page } from "@playwright/test";

/** Opens the game and waits for the home screen. `settings` are saved for the player first. */
export async function open(page: Page, settings?: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  if (settings || Object.keys(extra).length) await page.addInitScript(([s, x]) => {
    if (sessionStorage.getItem("e2e.seeded")) return;
    sessionStorage.setItem("e2e.seeded", "1");
    if (s) localStorage.setItem("pankh.settings.v1", JSON.stringify(s));
    for (const [k, v] of Object.entries(x as object)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
  }, [settings ?? null, extra] as const);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "PANKH" })).toBeVisible({ timeout: 20_000 });
}

/** The page must be free of errors other than the Edge Engine not running. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/^INFO: |favicon|8765|ERR_CONNECTION_REFUSED|ERR_INTERNET_DISCONNECTED|net::ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  return errors;
}

/** Controls measured for a made-up test player: head turn, nod and a long blink. */
export const HEAD = {
  mode: "full3d", source: "manual", createdAt: 1,
  x: { kind: "bidir", signal: "headYaw", restMu: 0, amp: 15, sign: 1 },
  y: { kind: "bidir", signal: "headPitch", restMu: 0, amp: 12, sign: 1 },
  action: { signal: "blinkR", restMu: 0.1, restSd: 0.03, amp: 0.7, holdMs: 400 },
};
export const EYES = { mode: "scan", source: "manual", createdAt: 1, action: HEAD.action };

/** Replaces the camera with a simulated face. Tests set window.face = { yaw, pitch, blink, seen }. */
export async function simulateFace(page: Page) {
  await page.evaluate(() => {
    const w = window as any;
    w.face = { yaw: 0, pitch: 0, gaze: 0, blink: 0, noise: 0, seen: true };
    let cb = (_: unknown) => {};
    const src = { name: "test", onFrame: (f: any) => { cb = f; }, start: async () => {}, stop: () => clearInterval(timer), setAdaptive: () => {}, stats: () => ({ device: "test", label: "test", latP50: 5, latP95: 8, rateHz: 30, perMin: 1800, fps: 30, adaptive: true, source: "browser" }) };
    let n = 0;
    const j = (k: number) => w.face.noise * Math.sin(++n * k);             // tracking noise
    const timer = setInterval(() => cb({ t: performance.now(), face: w.face.seen, signals: { headYaw: w.face.yaw + j(1.7), headPitch: w.face.pitch + j(2.3), headRoll: 0, gazeH: w.face.gaze, blinkL: 0.1 + w.face.blink, blinkR: 0.1 + w.face.blink } }), 33);
    w.pankh.useSource(src);
  });
}
export const game = <T>(page: Page, f: (p: any) => T) => page.evaluate(`(${f.toString()})(window.pankh)`) as Promise<T>;
