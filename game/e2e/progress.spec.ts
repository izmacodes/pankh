import { test, expect, type Page } from "@playwright/test";
import { HEAD, game, open } from "./helpers";

/** Flies a short Dawn Fields flight and reaches the gate (the bird is moved near the end). */
async function finish(page: Page, diyas = 5) {
  await game(page, (p) => { p.simSteps = 1; return p.startLevel(0, "journey"); });
  await expect.poll(() => game(page, (p) => p.game?.stats.timeMs ?? 0), { timeout: 30_000 }).toBeGreaterThan(300);
  await page.evaluate((n) => { const g = (window as any).pankh.game; g.stats.timeMs = 60_000; g.stats.diyas = n; g.stats.score = n * 10; g.bird.z = -g.level.length + 4; }, diyas);
  await expect(page.getByText(/complete!/)).toBeVisible({ timeout: 20_000 });
}

test("offline flight is in the report at once, survives a restart, then syncs without duplicates", async ({ page, context }) => {
  await open(page, { narration: false });
  await expect.poll(() => game(page, (p) => p.api.player?.share_code)).toBeTruthy();
  await context.setOffline(true);
  await finish(page);
  await page.getByRole("button", { name: "Open full report" }).click();
  await expect(page.locator("tr[data-flight]")).toHaveCount(1, { timeout: 2000 });
  await expect(page.getByRole("status").filter({ hasText: "Saved on this device" })).toBeVisible();
  await expect(page.locator(".report")).toContainText(/informational/i);
  await context.setOffline(false);
  await page.reload();
  await expect.poll(() => game(page, (p) => p.api.pending), { timeout: 20_000 }).toBe(0);
  await game(page, (p) => p.show("report"));
  await expect(page.getByRole("status").filter({ hasText: "Synced" })).toBeVisible();
  await expect(page.locator("tr[data-flight]")).toHaveCount(1);
  // Sending the same flight again does not create a second one.
  const n = await page.evaluate(async () => { const a = (window as any).pankh; const f = a.api.history.list()[0]; await a.api.history.put({ ...f, synced: false }); await a.api.sync(); return (await a.api.report(a.api.player.share_code)).sessions.length; });
  expect(n).toBe(1);
  for (const kind of ["CSV", "PDF"]) {
    const d = page.waitForEvent("download"); await page.getByRole("button", { name: `Export ${kind}` }).click();
    expect((await d).suggestedFilename()).toBe(`pankh-report.${kind.toLowerCase()}`);
  }
});

test("two real players on one leaderboard: right order, own row highlighted, offline flight marked", async ({ page, context }) => {
  await open(page, { narration: false, channel: "audio" });
  const name = `Asha ${Date.now() % 100000}`, other = `Ravi ${Date.now() % 100000}`;
  await game(page, (p) => p.show("players"));
  await page.getByLabel("My nickname").fill(name); await page.getByLabel("My nickname").blur();
  await finish(page, 12);
  await expect(page.locator(".board tr.me")).toContainText(name, { timeout: 15_000 });
  await game(page, (p) => p.show("players"));
  await page.getByLabel("Player name").fill(other); await page.getByRole("button", { name: "Add player" }).click();
  await game(page, (p) => { p.s.channel = "audio"; p.s.narration = false; });
  await finish(page, 20);
  await game(page, (p) => p.show("leaderboard"));
  await expect(page.locator(".board tr.me")).toContainText(other);
  await expect(page.locator(".your-rank")).toContainText(/You: #\d+/);
  const rows = await page.locator(".board tr").allTextContents();
  const a = rows.findIndex((r) => r.includes(other)), b = rows.findIndex((r) => r.includes(name));
  expect(a).toBeGreaterThan(0); if (b > 0) expect(a).toBeLessThan(b);
  for (const t of ["Today", "This week"]) { await page.getByRole("button", { name: t }).click(); await expect(page.locator(".board tr.me")).toContainText(other); }
  await context.setOffline(true);
  await finish(page, 25);
  await game(page, (p) => p.show("leaderboard"));
  await expect(page.locator(".board tr.me")).toContainText("Not synced yet");
});

test("same game, different bodies: cards of two real players, removable; examples are separate and labelled", async ({ page }) => {
  const rec = (m: object) => [{ at: Date.now(), mapping: m, top: [{ name: "headYaw", score: 9, usable: true }] }];
  const profiles = { active: "p1", list: [{ id: "p1", name: "Asha", createdAt: 1, showCard: true }, { id: "p2", name: "Ravi", createdAt: 2, showCard: true }, { id: "p3", name: "Private", createdAt: 3 }] };
  await open(page, { narration: false }, { "pankh.profiles.v1": profiles, "pankh.discoveries.v1": rec(HEAD), "pankh.discoveries.v1@p2": rec({ ...HEAD, y: undefined, mode: "lanes2d" }), "pankh.discoveries.v1@p3": rec(HEAD) });
  await page.getByRole("button", { name: /My Progress/ }).click();
  await page.getByRole("button", { name: /Same game, different bodies/ }).click();
  await expect(page.locator(".body-card")).toHaveCount(2);
  await expect(page.locator(".bodies")).not.toContainText(/Private|Simulated/);
  const modes = await page.locator(".body-card .mode").allTextContents(); expect(new Set(modes).size).toBe(2);
  await page.getByRole("button", { name: "Remove Ravi" }).click();
  await expect(page.locator(".body-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Demo examples" }).click();
  await expect(page.locator(".body-card")).toHaveCount(3);
  await expect(page.getByText("Simulated example")).toHaveCount(3);
});

test("Free Flight ends when the player chooses and shows a summary", async ({ page }) => {
  await open(page, { narration: false });
  await page.getByRole("button", { name: /Journey, Free Flight/ }).click();
  await page.getByRole("button", { name: /^Free Flight/ }).click();
  await page.getByRole("button", { name: /^Dawn Fields/ }).click();
  await expect.poll(() => game(page, (p) => p.game?.stats.timeMs ?? 0), { timeout: 30_000 }).toBeGreaterThan(3500);
  await page.evaluate(() => { const g = (window as any).pankh.game; g.bird.z = -700; });
  await page.waitForTimeout(800);
  expect(await game(page, (p) => p.game.state)).toBe("playing");        // past where the gate would be
  await page.keyboard.press("KeyP");
  await page.getByRole("button", { name: /Finish/ }).click();
  await expect(page.getByRole("heading", { name: "Free Flight summary" })).toBeVisible();
});

test("the leaderboard shows this flight the moment it ends, also offline, with the own rank highlighted", async ({ page, context }) => {
  await open(page, { narration: false });
  await context.setOffline(true);
  await finish(page, 9);
  await expect(page.locator(".board tr.me")).toContainText("you", { timeout: 300 });
  await expect(page.locator(".your-rank").last()).toContainText("You: #1");
});

test("a second, better flight races the own best as a ghost and is celebrated; the daily challenge counts once", async ({ page }) => {
  await open(page, { narration: false });
  await finish(page, 5);
  await finish(page, 15);
  await expect(page.getByText("New personal best")).toBeVisible();
  await game(page, (p) => p.startLevel(0, "journey"));
  await expect(page.locator(".racer[title='My best']")).toHaveCount(1);
  await game(page, (p) => p.quitToMenu());
  await page.getByRole("button", { name: /^Play Journey/ }).click();
  await page.getByRole("button", { name: /Daily challenge/ }).click();
  await expect(page.locator(".hud-tc")).toContainText("Daily challenge");
  await page.waitForTimeout(400);
  await page.evaluate(() => { const g = (window as any).pankh.game; g.stats.timeMs = 60_000; g.bird.z = -g.level.length + 4; });
  await expect(page.getByText(/Daily challenge done · 1 in a row/)).toBeVisible({ timeout: 20_000 });
  await page.locator(".results").getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: /^Play Journey/ }).click();
  await expect(page.getByRole("button", { name: /Daily challenge ✓/ })).toBeVisible();
});
