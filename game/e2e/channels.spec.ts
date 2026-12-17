import { test, expect, type Page } from "@playwright/test";
import { EYES, HEAD, game, open, simulateFace, watchErrors } from "./helpers";

/** Each channel flies Dawn Fields from the menu to the gate using only its own simulated input. */
async function fly(page: Page, pilot: string) {
  const errors = watchErrors(page);
  await expect(page.getByRole("heading", { name: "Your Controls" })).toBeVisible();
  expect(await page.locator(".ctl").count()).toBeGreaterThan(1);
  await page.getByRole("button", { name: "Fly!" }).click();
  await page.getByRole("button", { name: /^Dawn Fields/ }).click();
  await expect(page.locator("#hud.active")).toBeVisible();
  await expect(page.locator(".goal-card")).toContainText("Collect 25 diyas, fly through 3 rings, and reach the lantern gate.");
  await page.evaluate((p) => {
    const a = (window as any).pankh; a.simSteps = 4;
    const act = new Function("a", "next", "w", p);
    const t = setInterval(() => {
      const g = a.game; if (!g || g.state !== "playing") { clearInterval(t); return; }
      const next = g.entities.filter((e: any) => !e.done && (e.kind === "diya" || e.kind === "ring") && e.z < g.bird.z - 3).sort((x: any, y: any) => y.z - x.z)[0];
      act(a, next, window);
    }, 60);
  }, pilot);
  await expect(page.getByText(/complete!/)).toBeVisible({ timeout: 100_000 });
  const s = await game(page, (p) => ({ diyas: p.game.stats.diyas, boosts: p.game.stats.boosts, ch: p.lastFlight.channel, state: p.game.state }));
  expect(s.state).toBe("complete");
  expect(s.diyas).toBeGreaterThan(5);
  await expect(page.getByRole("heading", { name: "Session summary" })).toBeVisible();
  await expect(page.locator(".postcard")).toBeVisible();
  await expect(page.getByRole("button", { name: /Next sky/i })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
  return s;
}
const key = (code: string, down: string) => `const k = (c, on) => { w.keys ??= {}; if (!!w.keys[c] !== on) { w.keys[c] = on; w.dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { code: c, bubbles: true })); } }; if (next) { ${code} } ${down}`;

test.describe.configure({ timeout: 150_000 });

test("keyboard", async ({ page }) => {
  await open(page, { channel: "keys", narration: false });
  await game(page, (p) => p.show("practice"));
  // The practice lights up what is pressed.
  await page.keyboard.down("ArrowLeft");
  await expect(page.locator('[data-ctl="left"]')).toHaveClass(/lit/);
  await page.keyboard.up("ArrowLeft");
  await page.keyboard.press("Space");
  await expect(page.locator('[data-ctl="boost"]')).toHaveClass(/used/);
  const s = await fly(page, key('const dx = next.x - a.game.bird.x, dy = next.y - a.game.bird.y; k("ArrowRight", dx > 0.5); k("ArrowLeft", dx < -0.5); k("ArrowUp", dy > 0.5); k("ArrowDown", dy < -0.5);', 'k("Space", a.game.bird.z < -100 && Math.floor(-a.game.bird.z / 60) % 2 === 0);'));
  expect(s).toMatchObject({ ch: "keys" }); expect(s.boosts).toBeGreaterThan(0);
});

test("gamepad", async ({ page }) => {
  await open(page, { channel: "keys", narration: false });
  await page.evaluate(() => { const w = window as any; w.pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) }; navigator.getGamepads = () => [w.pad]; });
  await game(page, (p) => p.show("practice"));
  await page.evaluate(() => { (window as any).pad.axes = [1, 0]; });
  await expect(page.locator('[data-ctl="right"]')).toHaveClass(/lit/);
  await page.evaluate(() => { (window as any).pad.axes = [0, 0]; });
  const s = await fly(page, 'if (next) { const c = (v) => Math.max(-1, Math.min(1, v)); w.pad.axes = [c(next.x - a.game.bird.x), -c(next.y - a.game.bird.y)]; } w.pad.buttons[0].pressed = Math.floor(-a.game.bird.z / 50) % 3 === 1;');
  expect(s.boosts).toBeGreaterThan(0);
});

test("head and long blink", async ({ page }) => {
  await open(page, { channel: "head", mapping: HEAD, mappings: { head: HEAD }, narration: false });
  await simulateFace(page);
  await game(page, (p) => p.show("practice"));
  await page.evaluate(() => { (window as any).face.yaw = -14; });
  await expect(page.locator('[data-ctl="left"]')).toHaveClass(/lit/);
  await page.evaluate(() => { (window as any).face.yaw = 0; (window as any).face.noise = 0.6; });
  const s = await fly(page, 'if (next) { w.face.yaw = 15 * Math.max(-1, Math.min(1, next.x / 6)); w.face.pitch = 12 * Math.max(-1, Math.min(1, (next.y - 1.5) / 3)); } const t = performance.now() % 4000; w.face.blink = t < 700 ? 0.7 : 0;');
  expect(s).toMatchObject({ ch: "head" }); expect(s.boosts).toBeGreaterThan(0);
});

const LANE = "const lit = [-3.4, 0, 3.4][a.scan.index]; const want = next && Math.abs(next.x - lit) < 1.7 && Math.abs(a.game.target.x - lit) > 1;";
test("eyes only", async ({ page }) => {
  await open(page, { channel: "eyes", mapping: EYES, mappings: { eyes: EYES }, scanMs: 900, narration: false });
  await simulateFace(page);
  await game(page, (p) => p.show("practice"));
  const s = await fly(page, LANE.replace("[a.scan.index]", "[(a.scan.index + 0) % 3]") + " if (want && !w.busy) { w.busy = true; w.picks = (w.picks ?? 0) + 1; w.face.blink = 0.7; setTimeout(() => { w.face.blink = 0; }, 520); setTimeout(() => { w.busy = false; }, 900); }");
  expect(s).toMatchObject({ ch: "eyes" });
  expect(await page.evaluate(() => (window as any).picks)).toBeGreaterThan(2);
});

test("one switch, any key the player picks", async ({ page }) => {
  await open(page, { channel: "switch", scanMs: 800, narration: false });
  await game(page, (p) => p.show("practice"));
  await page.getByRole("button", { name: "Set my switch" }).click();
  await page.waitForTimeout(400); await page.keyboard.press("KeyJ");
  await expect(page.getByText("Key: J").first()).toBeVisible();
  await page.waitForTimeout(400);
  await page.keyboard.press("KeyJ");
  await expect(page.locator('[data-ctl="boost"]')).toHaveClass(/used/);
  const s = await fly(page, LANE + ' if (want && !w.busy) { w.busy = true; w.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyJ" })); w.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyJ" })); setTimeout(() => { w.busy = false; }, 300); }');
  expect(s).toMatchObject({ ch: "switch" });
  await page.reload();
  expect(await game(page, (p) => [p.s.switchKey, p.s.channel])).toEqual(["key:KeyJ", "switch"]);     // kept between sessions
});

test("voice", async ({ page }) => {
  await open(page, { channel: "voice", narration: false });
  await game(page, (p) => p.show("practice"));
  await page.evaluate(() => (window as any).pankh.onSpeech("boost"));
  await expect(page.locator('[data-ctl="boost"]')).toHaveClass(/used/);
  const s = await fly(page, 'if (!next || w.busy) return; const g = a.game, dx = next.x - g.target.x, dy = next.y - g.target.y; const say = dx > 1.8 ? "right" : dx < -1.8 ? "left" : dy > 1.3 ? "up" : dy < -1.3 ? "down" : -g.bird.z % 90 < 15 ? "boost" : ""; if (say) { w.busy = true; a.onSpokenWord(say); setTimeout(() => { w.busy = false; }, 250); }');
  expect(s).toMatchObject({ ch: "voice" }); expect(s.boosts).toBeGreaterThan(0);
});

test("audio-first", async ({ page }) => {
  await open(page, { channel: "audio", audioFirst: true, beacons: true });
  await game(page, (p) => p.show("practice"));
  await expect(page.getByRole("button", { name: "Hear a diya" })).toBeVisible();
  const s = await fly(page, key('const dx = next.x - a.game.target.x; k("ArrowRight", dx > 1.8); k("ArrowLeft", dx < -1.8);', ""));
  expect(s).toMatchObject({ ch: "audio" });
});

test("Ability Discovery from the first screen: follows the player's real movement and becomes their controls", async ({ page }) => {
  await open(page, { narration: false });
  // This simulated player can turn the head and blink long, and nothing else.
  await page.evaluate(() => {
    const a = (window as any).pankh, el = a.ensureSource; void el;
    a.ensureSource = async () => a.source;
  });
  await simulateFace(page);
  await page.evaluate(() => {
    const w = window as any; w.face.noise = 0.25;
    setInterval(() => {
      const move = document.querySelector(".phase.move"), t = document.querySelector(".prompt-text")?.textContent?.toLowerCase() ?? "";
      w.face.yaw = move && /turn/.test(t) ? (/left/.test(t) ? -16 : 16) : 0;
      w.face.blink = move && /blink|close/.test(t) ? 0.75 : 0;
    }, 40);
  });
  await page.getByRole("button", { name: /Discover my controls/ }).click();          // one action from a fresh start
  await page.getByRole("button", { name: /start/ }).click();
  await expect(page.locator(".prompt-text")).toContainText(/PANKH|bird|fly/i);             // the guided introduction, readable without sound
  await page.getByRole("button", { name: "Skip introduction" }).click();
  await expect(page.getByRole("heading", { name: "Your Controls" })).toBeVisible({ timeout: 100_000 });
  await expect(page.locator(".mode")).toContainText(/lanes|Lanes/);
  const m = await game(page, (p) => ({ x: p.s.mapping.x?.signal, act: p.s.mapping.action?.signal, live: p.face.runtime.mapping === p.s.mapping, ch: p.s.channel }));
  expect(m).toMatchObject({ x: "headYaw", live: true, ch: "face" }); expect(m.act).toMatch(/blink/);
  await expect(page.locator("#menubar")).toContainText("Menus: face");
  await page.getByRole("button", { name: "Add my card" }).click();
  await game(page, (p) => p.show("bodies"));
  await expect(page.locator(".body-card:not(.demo)")).toHaveCount(1);
  await expect(page.locator(".body-card")).toContainText("Head turn");
});

const meterTest = async (page: Page) => {
  // From a real head turn to the bird moving: well under the 150 ms the player can feel.
  const ms = await page.evaluate(async () => {
    const w = window as any, a = w.pankh, x0 = a.game.target.x, t = performance.now();
    w.face.yaw = 15; while (a.game.target.x < x0 + 0.1 && performance.now() - t < 2000) await new Promise(requestAnimationFrame);
    return performance.now() - t;
  });
  return ms;
};
test("head turn: the bird answers within 150 ms, and a resting, blinking, drifting face does nothing at all", async ({ page }) => {
  await open(page, { channel: "head", mapping: HEAD, mappings: { head: HEAD }, narration: false });
  await simulateFace(page);
  await game(page, (p) => p.startLevel(0, "free"));
  await page.evaluate(() => {
    const w = window as any, a = w.pankh; w.face.noise = 0.7; w.worst = 0; w.bad = [];
    w.life = setInterval(() => { const t = performance.now(); w.face.yaw = 2.2 * Math.sin(t / 9000); w.face.pitch = 1.8 * Math.sin(t / 7000); w.face.blink = t % 3100 < 160 ? 0.75 : 0; }, 25);
    w.look = setInterval(() => { w.worst = Math.max(w.worst, Math.abs(a.game.target.x)); if (a.game.stats.boosts) w.bad.push("boost"); if (a.game.paused) w.bad.push("pause"); }, 30);
  });
  await page.waitForTimeout(15_000);
  expect(await page.evaluate(() => (window as any).bad)).toEqual([]);
  expect(await page.evaluate(() => (window as any).worst)).toBeLessThan(0.05);
  await page.evaluate(() => { const w = window as any; clearInterval(w.life); clearInterval(w.look); w.face.blink = 0; w.face.yaw = 0; w.face.pitch = 0; });
  await page.waitForTimeout(800);
  const ms = await meterTest(page);
  console.log(`head turn → bird: ${Math.round(ms)} ms`);
  expect(ms).toBeLessThan(150);
});

test("eyes only set-up: looking left and right becomes steering when it is clear, and flies to the gate", async ({ page }) => {
  await open(page, { narration: false });
  await page.evaluate(() => { const a = (window as any).pankh; a.ensureSource = async () => a.source; });
  await simulateFace(page);
  await page.evaluate(() => { const w = window as any; w.player = setInterval(() => { const t = document.querySelector("#screen")?.textContent?.toLowerCase() ?? ""; w.face.gaze = /look left/.test(t) ? -0.4 : /look right/.test(t) ? 0.4 : 0; w.face.blink = /blink|close/.test(t) && w.pankh.screen === "calib" ? 0.7 : 0; }, 40); });
  await game(page, (p) => p.show("manual"));
  await page.getByRole("button", { name: /Eyes only/ }).click();
  await expect(page.getByRole("heading", { name: "Your Controls" })).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => clearInterval((window as any).player));
  expect(await game(page, (p) => [p.s.mapping.mode, p.s.mapping.x?.signal])).toEqual(["lanes2d", "gazeH"]);
  const s = await fly(page, 'if (next) w.face.gaze = next.x > 1.7 ? 0.4 : next.x < -1.7 ? -0.4 : 0;');
  expect(s).toMatchObject({ ch: "eyes" });
});
