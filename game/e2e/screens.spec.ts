import { test, expect, type Page } from "@playwright/test";
import { HEAD, game, open, watchErrors } from "./helpers";

const SHOTS = process.env.SHOTS_DIR;
const SCREENS = ["menu", "play", "match", "turn", "compare", "mycontrols", "progress", "system", "levels", "coop", "mybird", "discovery", "manual", "controls", "practice", "finetune", "report", "leaderboard", "stickers", "bodies", "settings", "about", "players"];

/** Nothing sticks out sideways, no button is cut off or covered by a neighbour, no text is clipped. */
const problems = (page: Page) => page.evaluate(() => {
  const out: string[] = [], s = document.querySelector("#screen")!;
  if (s.scrollWidth > s.clientWidth + 1) out.push(`sideways overflow ${s.scrollWidth} > ${s.clientWidth}`);
  const bs = [...s.querySelectorAll<HTMLElement>("button, input, h1, h2, h3")].filter((e) => e.offsetParent);
  const name = (e: HTMLElement) => `${e.tagName} "${(e.getAttribute("aria-label") ?? e.textContent ?? "").slice(0, 40)}"`;
  const boxes = bs.map((e) => e.getBoundingClientRect());
  bs.forEach((e, i) => {
    const r = boxes[i];
    if (r.left < -1 || r.right > innerWidth + 1) out.push(`${name(e)} outside the window`);
    if (e.tagName === "BUTTON" && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 2)) out.push(`${name(e)} text clipped`);
    for (let j = i + 1; j < bs.length; j++) {
      const q = boxes[j];
      if (e.contains(bs[j]) || bs[j].contains(e)) continue;
      if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 3 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 3) out.push(`${name(e)} overlaps ${name(bs[j])}`);
    }
  });
  return out;
});

for (const [w, h] of [[1366, 768], [1920, 1080]]) for (const look of ["normal", "large high-contrast"]) {
  test(`every screen fits at ${w}×${h} (${look})`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: w, height: h });
    const errors = watchErrors(page), big = look !== "normal";
    await open(page, { channel: "head", mapping: HEAD, mappings: { head: HEAD }, narration: false, ...(big ? { textScale: 1.4, contrast: true, reducedMotion: true } : {}) });
    const bad: string[] = [];
    for (const name of SCREENS) {
      await page.evaluate((n) => (window as any).pankh.show(n), name);
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
      bad.push(...(await problems(page)).map((p) => `${name}: ${p}`));
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${w}${big ? "-big" : ""}-${name}.png` });
    }
    for (const tab of ["Hearing", "Moving", "Voice", "Engine & privacy"]) {
      await page.evaluate(() => (window as any).pankh.show("settings"));
      await page.getByRole("button", { name: tab, exact: true }).click();
      await page.waitForTimeout(150);
      bad.push(...(await problems(page)).map((p) => `settings ${tab}: ${p}`));
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${w}${big ? "-big" : ""}-settings-${tab.split(" ")[0]}.png` });
    }
    expect(bad, bad.join("\n")).toEqual([]);
    expect(errors, errors.join("\n")).toEqual([]);
    expect(await game(page, (p) => p.screen)).toBe("settings");
  });
}
