import { test, expect } from "@playwright/test";
import { HEAD, game, open, simulateFace, watchErrors } from "./helpers";

test.describe.configure({ timeout: 200_000 });

test("Challenge: two players with different controls, one sky, then a comparison made of their real flights", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, { channel: "head", mapping: HEAD, mappings: { head: HEAD }, narration: false });
  await page.evaluate(() => { const a = (window as any).pankh; a.ensureSource = async () => a.source; });
  await simulateFace(page);
  await page.getByRole("button", { name: /^Play Journey/ }).click();
  await page.getByRole("button", { name: /^Challenge/ }).click();
  await page.getByLabel("New player's nickname").fill("Ravi");
  await page.getByRole("button", { name: "Add player" }).click();
  await expect(page.getByRole("button", { name: /2 players/ })).toBeVisible();
  // Player 2 chooses their own way to play, then the lobby is back with player 1 as host.
  const host = await game(page, (p) => p.match ?? p.s.channel);
  expect(host).toBe("head");
  await page.getByRole("button", { name: "Other controls for Ravi" }).click();
  await page.getByRole("button", { name: /Keyboard/ }).first().click();
  await page.getByRole("button", { name: /Back to the Challenge/ }).click();
  await expect(page.locator(".duel-card.on")).toHaveCount(2);
  expect(await game(page, (p) => p.s.channel)).toBe("head");
  await page.getByRole("button", { name: /Start: 2 players/ }).click();

  for (const [n, pilot] of [[1, "head"], [2, "keys"]] as const) {
    await expect(page.getByText(`Turn ${n} of 2`)).toBeVisible({ timeout: 100_000 });
    expect(await game(page, (p) => p.s.channel)).toBe(pilot);
    if (n === 2) await expect(page.getByText(/will fly with you as a ghost bird/)).toBeVisible();
    await page.getByRole("button", { name: "Start my flight" }).click();
    await expect(page.locator(".racer:not(.me)")).toHaveCount(n - 1);                // the player who flew before is in the race
    if (n === 2) { await expect(page.locator(".place")).toHaveText(/(1st|2nd) of 2/); await page.waitForTimeout(2500); if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/ghost.png` }); }
    await page.evaluate((who) => {
      const w = window as any, a = w.pankh; a.simSteps = 4;
      const t = setInterval(() => {
        const g = a.game; if (!g || g.state !== "playing") { clearInterval(t); w.face.yaw = 0; return; }
        const e = g.entities.filter((x: any) => !x.done && x.kind === "diya" && x.z < g.bird.z - 3).sort((x: any, y: any) => y.z - x.z)[0]; if (!e) return;
        if (who === "head") { w.face.yaw = 15 * Math.max(-1, Math.min(1, e.x / 6)); return; }
        const k = (c: string, on: boolean) => w.dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { code: c }));
        k("ArrowRight", e.x - g.bird.x > 0.5); k("ArrowLeft", e.x - g.bird.x < -0.5);
      }, 60);
    }, pilot);
  }
  await expect(page.getByRole("heading", { name: /wins!|A tie/ })).toBeVisible({ timeout: 100_000 });
  const rows = page.locator(".cmp-row"); await expect(rows).toHaveCount(2);
  for (const c of ["score", "accuracy", "reaction", "stars"]) await expect(rows.first()).toContainText(c);
  await expect(page.locator(".compare")).toContainText("Head turn"); await expect(page.locator(".compare")).toContainText("Ravi");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/compare-real.png` });
  const saved = await game(page, (p) => p.api.history.list().filter((f: any) => f.matchId).map((f: any) => [f.name, f.mode, f.score, f.accuracy]));
  expect(saved).toHaveLength(2); expect(new Set(saved.map((x: any) => x[0])).size).toBe(2); expect(saved.every((x: any) => x[1] === "challenge" && x[3] > 0 && x[3] <= 1)).toBe(true);
  expect(await game(page, (p) => p.s.channel)).toBe("head");                      // the host is the active player again
  await page.getByRole("button", { name: "Leaderboards" }).click();
  await page.getByRole("button", { name: /^Keyboard/ }).click();           // ranked among players with the same controls
  await expect(page.locator("#screen")).toContainText("Ravi");
  expect(errors, errors.join("\n")).toEqual([]);
});
