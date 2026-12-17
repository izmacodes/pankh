import { test, expect, type Page } from "@playwright/test";

const SHOTS = process.env.SHOTS_DIR;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

test("menu → play level 1 with keyboard → results saved → leaderboard", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|8765|ERR_CONNECTION_REFUSED|net::ERR_FAILED/.test(m.text())) errors.push(m.text()); });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "PANKH" })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1200);
  await shot(page, "01-menu");

  await page.getByRole("button", { name: /Journey, Free Flight/ }).click();
  await page.getByRole("button", { name: /^Journey/ }).click();
  await expect(page.getByText("Choose a sky")).toBeVisible();
  await shot(page, "02-levels");
  await page.getByRole("button", { name: /^Dawn Fields/ }).click();
  await expect(page.locator("#hud.active")).toBeVisible();

  // Fly for a few seconds with the keyboard.
  await page.keyboard.down("ArrowLeft"); await page.waitForTimeout(700); await page.keyboard.up("ArrowLeft");
  await page.keyboard.press("Space");
  await page.keyboard.down("ArrowUp"); await page.waitForTimeout(700); await page.keyboard.up("ArrowUp");
  await page.waitForTimeout(2500);
  await shot(page, "03-playing");
  // Software rendering in CI is slow to start; wait for 2 s of flight time instead of wall time.
  await expect.poll(async () => page.evaluate(() => (window as any).pankh.game.stats.timeMs), { timeout: 30_000 }).toBeGreaterThan(2000);

  // Pause (P) and resume.
  await page.keyboard.press("KeyP");
  await expect(page.getByRole("dialog", { name: "Paused" })).toBeVisible();
  await shot(page, "04-paused");
  await page.getByRole("button", { name: /Resume/ }).click();

  // Fast-forward to the lantern gate.
  await page.evaluate(() => { const g = (window as any).pankh.game; g.stats.timeMs = 60_000; g.bird.z = -615; });
  await expect(page.getByText(/complete!/)).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  await shot(page, "05-results");

  // Session + metrics sync to the API, then the player appears on the board.
  await expect.poll(async () => page.evaluate(() => (window as any).pankh.api.pending), { timeout: 15_000 }).toBe(0);
  const board = await page.evaluate(async () => (await fetch("/api/leaderboard?level=1&channel=keys")).json());
  expect(board.length).toBeGreaterThan(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Ability Discovery screen + same game, different bodies", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "PANKH" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: /My Progress/ }).click();
  await page.getByRole("button", { name: /Same game, different bodies/ }).click();
  await expect(page.locator(".body-card")).toHaveCount(0);            // no examples mixed in with real players
  await page.getByRole("button", { name: "Demo examples" }).click();
  await expect(page.locator(".body-card")).toHaveCount(3);
  const modes = await page.locator(".body-card .mode").allTextContents();
  expect(new Set(modes).size).toBeGreaterThan(1);           // different bodies → different control schemes
  await page.waitForTimeout(600);
  await shot(page, "06-bodies");

  await page.getByRole("button", { name: "Back", exact: true }).click(); await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: /Discover my controls/ }).click();
  await page.getByRole("button", { name: /start/ }).click();
  // Fake camera (no real face): MediaPipe loads, live signal bars render.
  await expect(page.locator(".sig")).toHaveCount(14, { timeout: 45_000 });
  await page.waitForTimeout(2500);
  await shot(page, "07-discovery");
});

test("recorded narration, sticker book, my bird and the 4th sky", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "PANKH" })).toBeVisible({ timeout: 20_000 });
  // The narrator plays a recorded clip (never a browser voice reading symbols).
  await page.getByRole("button", { name: /Settings & Intel/ }).click();
  await page.getByRole("button", { name: /Settings & accessibility/ }).click();
  await page.getByRole("button", { name: "Hearing" }).click();
  await page.getByRole("button", { name: /Test voice/ }).click();
  await expect(page.locator("#captions")).toContainText("Hello! I will guide your flight.");
  await expect.poll(async () => page.evaluate(() => (window as any).pankh.narrator.lastSource)).toBe("clip");
  await page.getByRole("button", { name: "Back", exact: true }).click(); await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: /My Progress/ }).click();
  await page.getByRole("button", { name: /Sticker book/ }).click();
  await expect(page.locator(".sticker")).toHaveCount(16);
  await page.getByRole("button", { name: "Back", exact: true }).click(); await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: /Journey, Free Flight/ }).click();
  await page.getByRole("button", { name: /My bird/ }).click();
  await page.getByRole("button", { name: /Peacock colours/ }).click();
  await expect(page.getByRole("button", { name: /Peacock colours/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: /^Journey/ }).click();
  await expect(page.locator(".level-card")).toHaveCount(4);
  await expect(page.getByRole("button", { name: /^Sankranti Skies/ })).toBeDisabled();      // Journey opens in order…
  await page.evaluate(() => { (window as any).pankh.s.unlockAll = true; (window as any).pankh.show("levels"); });   // …unless "Unlock every sky" is on
  await page.getByRole("button", { name: /^Sankranti Skies/ }).click();
  await expect(page.locator("#hud.active")).toBeVisible();
  await page.waitForTimeout(2500);
  await shot(page, "13-sankranti");
  await page.evaluate(() => { const g = (window as any).pankh.game; g.stats.timeMs = 70_000; g.bird.z = -795; });
  await expect(page.locator(".postcard")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".postcard")).toContainText("Makar Sankranti");
  await page.waitForTimeout(1500);
  await shot(page, "14-postcard");
});

test("a player the server no longer knows is re-registered (fresh share code, report works)", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("pankh.player.v1", JSON.stringify({ id: "00000000-dead-beef-0000-000000000000", token: "00000000-dead-beef-0000-000000000000.x", share_code: "64D6KVSH", handle: "Kite-1234" })));
  await page.reload();
  await expect.poll(async () => page.evaluate(() => (window as any).pankh.api.player?.share_code), { timeout: 15_000 }).not.toBe("64D6KVSH");
  await page.getByRole("button", { name: /My Progress/ }).click();
  await page.getByRole("button", { name: /Caregiver progress report/ }).click();
  await page.getByRole("button", { name: /Show report/ }).click();
  await expect(page.getByText(/No flights saved for this player yet|sessions/).first()).toBeVisible();
});

test("voice navigation: say button names, go back, and get help for unknown phrases", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "PANKH" })).toBeVisible({ timeout: 20_000 });
  const speak = (t: string) => page.evaluate((x) => (window as any).pankh.onSpeech(x, true), t);
  await speak("play");
  await speak("journey");
  await expect(page.getByText("Choose a sky")).toBeVisible();
  await speak("dawn fields");
  await expect(page.locator("#hud.active")).toBeVisible();
  await speak("banana sandwich");                                   // unknown while flying → spoken help
  await expect(page.locator("#captions")).toContainText("Say left, right, up, down, boost or pause");
  await page.keyboard.press("KeyP");
  await speak("resume");
  await expect.poll(async () => page.evaluate(() => (window as any).pankh.game.paused)).toBe(false);
  await page.evaluate(() => (window as any).pankh.quitToMenu());
  await speak("settings and intel");
  await expect(page.getByRole("heading", { name: /Settings/ })).toBeVisible();
  await speak("go back");
  await expect(page.getByRole("heading", { name: "PANKH" })).toBeVisible();
  await speak("what a lovely day");
  await expect(page.locator("#captions")).toContainText("Say a button name");
});

test("settings, one-switch channel and accessibility toggles", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "PANKH" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: /Settings & Intel/ }).click();
  await page.getByRole("button", { name: /Settings & accessibility/ }).click();
  await page.getByRole("switch", { name: "High contrast" }).click();
  await expect(page.locator("html.contrast")).toHaveCount(1);
  await shot(page, "08-settings");
  await page.getByRole("button", { name: "Back", exact: true }).click(); await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: /My Controls/ }).click();
  await page.getByRole("button", { name: /Choose how to play/ }).click();
  await page.getByRole("button", { name: /One switch/ }).click();
  await page.getByRole("button", { name: "Fly!" }).click();
  await page.getByRole("button", { name: /^Dawn Fields/ }).click();
  await expect(page.locator("#hud.active")).toBeVisible();
  await page.waitForTimeout(1500);
  await page.mouse.click(683, 500);                         // the switch: select the lit lane
  await page.waitForTimeout(2000);
  await shot(page, "09-switch-scan");
  const lanes = await page.evaluate(() => (window as any).pankh.game.lanesMode);
  expect(lanes).toBe(true);
});
