import { test, expect } from "@playwright/test";
import { game, open, watchErrors } from "./helpers";

test("co-op: ready check, separate roles, live indicators, credits, swap", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { narration: false });
  await page.getByRole("button", { name: /two-player co-op/ }).click();
  await page.getByRole("button", { name: /Kite & Charkhi/ }).click();
  await page.getByLabel("Player 1 name").fill("Asha"); await page.getByLabel("Player 1 name").blur();
  await page.getByLabel("Player 2 name").fill("Ravi"); await page.getByLabel("Player 2 name").blur();
  await page.keyboard.down("KeyA"); await expect(page.locator(".slot.p1")).toHaveClass(/lit/); await expect(page.locator(".slot.p1 .ready")).toHaveText("✓ Ready");
  await expect(page.locator(".slot.p2 .ready")).toHaveText("Not tested yet"); await page.keyboard.up("KeyA");
  await page.keyboard.down("ArrowUp"); await expect(page.locator(".slot.p2 .ready")).toHaveText("✓ Ready"); await page.keyboard.up("ArrowUp");
  await page.getByRole("button", { name: /Choose a sky together/ }).click();
  await page.getByRole("button", { name: /^Dawn Fields/ }).click();
  await expect(page.locator(".coop-panel")).toHaveCount(2);
  await expect(page.locator(".coop-panel.p1")).toContainText("Asha"); await expect(page.locator(".coop-panel.p2")).toContainText("Charkhi · height + boost");
  await page.waitForTimeout(500);
  const at = () => game(page, (p) => ({ x: p.game.target.x, y: p.game.target.y, boost: p.game.boostT > 0 }));
  // P1: sideways only.
  let a = await at();
  await page.keyboard.down("KeyD"); await expect(page.locator(".coop-panel.p1")).toHaveClass(/lit/); await page.waitForTimeout(300); await page.keyboard.up("KeyD");
  let b = await at(); expect(b.x).toBeGreaterThan(a.x + 0.3); expect(Math.abs(b.y - a.y)).toBeLessThan(0.05);
  // P1 cannot climb, P2 cannot steer.
  await page.keyboard.down("KeyW"); await page.keyboard.down("ArrowRight"); await page.waitForTimeout(400); await page.keyboard.up("KeyW"); await page.keyboard.up("ArrowRight");
  const c = await at(); expect(Math.abs(c.y - b.y)).toBeLessThan(0.05); expect(Math.abs(c.x - b.x)).toBeLessThan(0.35);
  // P2: height and boost.
  await page.keyboard.down("ArrowUp"); await expect(page.locator(".coop-panel.p2")).toHaveClass(/lit/); await page.waitForTimeout(300); await page.keyboard.up("ArrowUp");
  expect((await at()).y).toBeGreaterThan(c.y + 0.2);
  await page.keyboard.press("Space"); await expect.poll(async () => (await at()).boost).toBe(true);
  await expect(page.locator(".coop-panel.p2 .coop-stat")).toContainText("1 boosts");
  await page.evaluate(() => { const g = (window as any).pankh.game; g.stats.timeMs = 60_000; g.bird.z = -g.level.length + 6; });
  await expect(page.getByText(/complete!/)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".coop-results")).toContainText("Asha"); await expect(page.locator(".coop-results")).toContainText("1 boosts");
  expect(await game(page, (p) => p.lastFlight.channel)).toBe("coop");
  await page.getByRole("button", { name: "Swap roles" }).click();
  await expect(page.getByLabel("Player 1 name")).toHaveValue("Ravi");
  await page.getByRole("button", { name: "Back", exact: true }).click(); expect(await game(page, (p) => [p.coopOn, p.s.channel])).toEqual([false, "keys"]);
  expect(errors, errors.join("\n")).toEqual([]);
});
