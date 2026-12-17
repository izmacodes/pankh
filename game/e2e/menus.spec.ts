import { test, expect } from "@playwright/test";
import { EYES, HEAD, game, open, simulateFace } from "./helpers";

const moves = (p: any) => p.scanner.moves;

test("fresh player: one minute without touching anything, nothing moves and no camera or microphone starts", async ({ page }) => {
  await open(page);
  const focus = () => page.evaluate(() => document.activeElement?.tagName + (document.activeElement?.textContent ?? ""));
  const before = await focus();
  await page.waitForTimeout(60_000);
  expect(await game(page, moves)).toBe(0);
  await expect(page.locator(".scan-focus")).toHaveCount(0);
  expect(await focus()).toBe(before);
  await expect(page.locator("#menubar")).toContainText("Menus: mouse / keyboard");
  await expect(page.locator("#menubar")).not.toContainText(/Camera on|Listening/);
});

test("saved face profile: a player sitting still for a minute moves nothing; a held head turn moves one step", async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, { channel: "head", mapping: HEAD, mappings: { head: HEAD }, faceMenus: true, narration: false });
  await simulateFace(page);
  await page.evaluate(() => { (window as any).face.noise = 3; (window as any).face.yaw = 1.5; });     // natural sway and tracking noise
  await page.waitForTimeout(60_000);
  expect(await game(page, moves)).toBe(0);
  await expect(page.locator("#menubar")).toContainText("Menus: head");
  await expect(page.getByRole("button", { name: "Turn camera off" })).toBeVisible();

  const yaw = (v: number) => page.evaluate((y) => { (window as any).face.yaw = y; }, v);
  await yaw(14); await page.waitForTimeout(120); await yaw(0); await page.waitForTimeout(500);
  expect(await game(page, moves)).toBe(0);                          // a quick glance is not a command
  await yaw(14); await page.waitForTimeout(2500);
  expect(await game(page, moves)).toBe(1);                          // held: exactly one step
  await yaw(0); await page.waitForTimeout(600); await yaw(14); await page.waitForTimeout(1000); await yaw(0);
  expect(await game(page, moves)).toBe(2);

  await page.mouse.move(300, 600); await page.mouse.move(340, 640);  // mouse use pauses face navigation
  await expect(page.locator(".scan-focus")).toHaveCount(0);
  await page.waitForTimeout(400); await yaw(14); await page.waitForTimeout(1200);
  expect(await game(page, moves)).toBe(2);
  await page.getByRole("button", { name: "Turn camera off" }).click();
  await expect(page.locator("#menubar")).not.toContainText("Camera on");
});

test("menu scanning: only when chosen, says so, works with a press anywhere, pauses for the mouse, one tap stops it", async ({ page }) => {
  await open(page, { channel: "switch", scanMenus: true, scanMs: 700, narration: false });
  await expect(page.locator("#menubar")).toContainText("Menu scanning on · press your switch to choose");
  await expect(page.locator(".scan-focus")).toContainText("My Controls", { timeout: 15_000 });
  await page.keyboard.press("KeyJ");
  await expect(page.getByRole("heading", { name: "My Controls" })).toBeVisible();
  await expect.poll(() => game(page, moves)).toBeGreaterThan(4);

  await page.mouse.move(300, 700); await page.mouse.move(360, 740);
  await page.waitForTimeout(200);
  const n = await game(page, moves);
  await page.waitForTimeout(3000);
  expect(await game(page, moves)).toBe(n);
  await page.getByRole("button", { name: "Stop scanning" }).click();
  await expect(page.locator("#menubar")).toContainText("Menus: mouse / keyboard");
  expect(await game(page, (p) => p.s.scanMenus)).toBe(false);
});

test("keyboard only: arrows step, Tab focuses, Enter opens, Escape goes back", async ({ page }) => {
  await open(page);
  await page.keyboard.press("ArrowDown"); await page.waitForTimeout(150);
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".scan-focus")).toContainText("Play");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Play", exact: true })).toBeVisible();
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.textContent)).toContain("Journey");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "PANKH" })).toBeVisible();
});

test("pause from every channel, and resume from the pause menu with the same input", async ({ page }) => {
  await open(page, { channel: "eyes", mapping: EYES, mappings: { eyes: EYES }, faceMenus: true, scanMenus: true, scanMs: 800, narration: false });
  await simulateFace(page);
  await game(page, (p) => p.startLevel(0, "journey"));
  const paused = () => game(page, (p) => p.game.paused), slow = { timeout: 20_000 }, blink = (ms: number) => page.evaluate((t) => { (window as any).face.blink = 0.7; setTimeout(() => { (window as any).face.blink = 0; }, t); }, ms);
  await expect.poll(() => game(page, (p) => p.game.stats.timeMs), { timeout: 30_000 }).toBeGreaterThan(400);
  await blink(2400); await expect.poll(paused, slow).toBe(true);
  await page.waitForTimeout(2600);
  await expect(page.locator(".scan-focus")).toContainText("Resume", { timeout: 20_000 });
  await blink(520);
  await expect.poll(paused, slow).toBe(false);
  // The face disappears: pauses by itself, and continues when it returns.
  await page.evaluate(() => { (window as any).face.seen = false; }); await expect.poll(paused, slow).toBe(true);
  await page.evaluate(() => { (window as any).face.seen = true; }); await expect.poll(paused, slow).toBe(false);
  await game(page, (p) => p.quitToMenu());

  await game(page, (p) => { p.s.channel = "switch"; p.s.faceMenus = false; p.startLevel(0, "journey"); });
  await page.waitForTimeout(500);
  await page.keyboard.down("KeyJ"); await page.waitForTimeout(1800); await page.keyboard.up("KeyJ");
  await expect.poll(paused, slow).toBe(true);
  await expect(page.locator(".scan-focus")).toContainText("Resume", { timeout: 20_000 });
  await page.keyboard.press("KeyJ");
  await expect.poll(paused, slow).toBe(false);
  await game(page, (p) => p.quitToMenu());

  await game(page, (p) => { p.s.channel = "voice"; p.s.scanMenus = false; p.startLevel(0, "journey"); });
  await page.waitForTimeout(300);
  await page.evaluate(() => (window as any).pankh.onSpeech("pause")); await expect.poll(paused, slow).toBe(true);
  await page.evaluate(() => (window as any).pankh.onSpeech("resume")); await expect.poll(paused, slow).toBe(false);
});
