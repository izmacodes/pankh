import { test, expect } from "@playwright/test";
import { game, open } from "./helpers";

test("with the camera AI running, nothing is sent to any other server", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (r) => { const u = new URL(r.url()); if (/^(https?|wss?):$/.test(u.protocol) && !/^(127\.0\.0\.1|localhost)$/.test(u.hostname)) outside.push(u.origin); });
  // The library reports once a minute; here it gets the chance every second.
  await page.addInitScript(() => { const every = window.setInterval.bind(window); (window as any).minute = 0; window.setInterval = ((f: any, ms: number, ...a: any[]) => { if (ms === 60_000) { (window as any).minute++; ms = 1000; } return every(f, ms, ...a); }) as any; });
  await open(page, { narration: false });
  await game(page, (p) => p.ensureSource().then(() => undefined));
  await expect.poll(() => game(page, (p) => p.engineStats()?.perMin ?? 0), { timeout: 60_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(5000);
  expect(await page.evaluate(() => (window as any).minute)).toBeGreaterThan(0);       // the reporter is there, and silent
  expect(outside).toEqual([]);
});
