import { test, expect, type Page } from "@playwright/test";
import { game, open } from "./helpers";

const speak = (page: Page, t: string) => page.evaluate((x) => (window as any).pankh.onSpeech(x, true), t);
const captions = (page: Page) => page.locator("#captions");

test("saying what is on a button presses exactly that button, and every phrase gets an answer", async ({ page }) => {
  await open(page, { narration: false });
  await speak(page, "my progress");
  await expect(page.getByRole("heading", { name: "My Progress" })).toBeVisible();
  await expect(captions(page)).toContainText("Heard “my progress” → My Progress");
  await speak(page, "leaderboards"); await expect(page.getByRole("heading", { name: "Leaderboards" })).toBeVisible();
  await speak(page, "go back"); await expect(page.getByRole("heading", { name: "My Progress" })).toBeVisible();
  await speak(page, "go back"); await expect(page.getByRole("heading", { name: "PANKH" })).toBeVisible();
  await speak(page, "play"); await speak(page, "journey");
  await expect(page.getByRole("heading", { name: "Choose a sky" })).toBeVisible();
  await speak(page, "banana sandwich");
  await expect(captions(page)).toContainText("Didn't catch that. Say a button name or “show numbers”");
  expect(await game(page, (p) => p.screen)).toBe("levels");
  await speak(page, "dawn fields");
  await expect(page.locator("#hud.active")).toBeVisible();
});

test("show numbers: badges on every button, saying a number presses that one", async ({ page }) => {
  await open(page, { voiceControl: true, narration: false });
  await speak(page, "show numbers");
  await expect(page.locator(".num").first()).toBeVisible();
  const n = await page.evaluate(() => { const a = (window as any).pankh; return a.voiceItems().findIndex((e: HTMLElement) => /Settings & Intel/.test(e.textContent!)) + 1; });
  await expect(page.locator(".num").nth(n - 1)).toHaveText(String(n));
  await speak(page, ["", "one", "two", "three", "four", "five", "six", "seven"][n]);
  await expect(page.getByRole("heading", { name: "Settings & Intel" })).toBeVisible();
  await speak(page, "ninety");
  await expect(captions(page)).toContainText("There is no button 90 here");
  await speak(page, "hide numbers");
  await expect(page.locator(".num")).toHaveCount(0);
});

test("two possible buttons: asks which one and waits", async ({ page }) => {
  await open(page, { narration: false });
  await page.evaluate(() => { const b = (t: string) => Object.assign(document.createElement("button"), { textContent: t, className: "btn", onclick: () => { (window as any).hit = t; } }); document.querySelector(".sections")!.append(b("Open red kite"), b("Open blue kite")); });
  await speak(page, "open kite");
  await expect(captions(page)).toContainText("Did you mean “Open red kite” (1) or “Open blue kite” (2)?");
  await expect(page.locator(".num")).toHaveCount(2);
  expect(await page.evaluate(() => (window as any).hit)).toBeUndefined();
  await speak(page, "two");
  expect(await page.evaluate(() => (window as any).hit)).toBe("Open blue kite");
});

test("flying by voice: each word acts once, quickly, and a repeat within 400 ms is ignored", async ({ page }) => {
  await open(page, { channel: "voice", narration: false });
  await game(page, (p) => p.startLevel(0, "journey"));
  await page.waitForTimeout(600);
  const target = () => game(page, (p) => p.game.target.x);
  expect(await target()).toBe(0);
  const ms = await page.evaluate(async () => { const a = (window as any).pankh, t = performance.now(); a.onSpokenWord("left"); a.onSpokenWord("left"); while (a.game.target.x === 0) await new Promise(requestAnimationFrame); return performance.now() - t; });
  expect(ms).toBeLessThan(400);
  await page.waitForTimeout(750);
  await speak(page, "left");                                        // the recogniser's final text arrives later
  await page.waitForTimeout(300);
  expect(await target()).toBeCloseTo(-3.4);                        // the middle to the left lane: one step
  await page.waitForTimeout(500);
  await speak(page, "right"); await page.waitForTimeout(500); await speak(page, "right");
  await expect.poll(target).toBeCloseTo(3.4);
  await speak(page, "what a lovely day");
  await expect(captions(page)).toContainText("Say left, right, up, down, boost or pause");
});

test("voice can be switched off by voice, button and keyboard, and push to talk only listens while held", async ({ page }) => {
  await open(page, { voiceControl: true, narration: false });
  await expect(page.locator("#menubar")).toContainText(/Listening · Built-in recogniser/, { timeout: 45_000 });
  await speak(page, "voice off");
  await expect(page.locator("#menubar")).not.toContainText("Listening");
  await page.keyboard.press("KeyV");
  await expect(page.locator("#menubar")).toContainText("Listening", { timeout: 20_000 });
  await page.evaluate(() => { const a = (window as any).pankh; a.s.voiceMode = "ptt"; a.applyVoiceMode(); });
  await expect(page.locator("#menubar")).toContainText("Hold V to talk");
  await page.keyboard.down("KeyV"); await expect(page.locator("#menubar")).toContainText("Listening");
  await page.keyboard.up("KeyV"); await expect(page.locator("#menubar")).toContainText("Hold V to talk");
  await page.getByRole("button", { name: "Voice off" }).click();
  await expect(page.locator("#menubar")).not.toContainText("Hold V");
  expect(await game(page, (p) => p.s.voiceControl)).toBe(false);
});

test("wake word: menus listen only after “Pankh”", async ({ page }) => {
  await open(page, { voiceMode: "wake", narration: false });
  await speak(page, "play");
  expect(await game(page, (p) => p.screen)).toBe("menu");
  const wake = await page.evaluate(() => (window as any).wakeWord ?? "pankh");
  await speak(page, `${wake} play`);
  await expect(page.getByRole("heading", { name: "Play", exact: true })).toBeVisible();
});

test("no echo loop: the microphone is shut while the bird talks, and “didn't catch that” is spoken at most once", async ({ page }) => {
  await open(page, { voiceControl: true });
  await page.evaluate(() => {
    const a = (window as any).pankh, w = window as any; w.spoken = []; w.muted = [];
    const say = a.narrator.say.bind(a.narrator); a.narrator.say = (l: any, i: boolean) => { w.spoken.push(l.en); return say(l, i); };
    const m = a.listener.setMuted.bind(a.listener); a.listener.setMuted = (on: boolean) => { w.muted.push([on, performance.now()]); m(on); };
  });
  for (let i = 0; i < 6; i++) { await speak(page, "banana sandwich"); await page.waitForTimeout(400); }
  expect(await page.evaluate(() => (window as any).spoken.length)).toBe(1);
  expect(await game(page, (p) => p.listener.isMuted)).toBe(true);
  // The loudspeaker's own words come back through the recogniser: nothing is pressed and nothing is said.
  const line = await page.evaluate(() => (window as any).spoken[0]);
  await speak(page, line);
  await page.waitForFunction(() => !(window as any).pankh.narrator.busy && !(window as any).pankh.listener.isMuted, null, { timeout: 20_000 });
  await speak(page, line); await speak(page, "say a button name");
  expect(await page.evaluate(() => (window as any).spoken.length)).toBe(1);
  expect(await game(page, (p) => p.screen)).toBe("menu");
  const gap = await page.evaluate(() => { const m = (window as any).muted; return m[m.length - 1][0] === false; });
  expect(gap).toBe(true);
});

test("“fly with my controls” presses that button, and a half-heard name is checked first", async ({ page }) => {
  await open(page, { narration: false, channel: "keys", lastLevel: 0 });
  await page.evaluate(() => document.querySelector(".sections")!.append(Object.assign(document.createElement("button"), { textContent: "Elephant parade", className: "btn", onclick: () => { (window as any).hit = 1; } })));
  await speak(page, "elephant parody");
  expect(await page.evaluate(() => (window as any).hit)).toBeUndefined();
  await expect(captions(page)).toContainText("Did you mean “Elephant parade”? Say yes or no.");
  await speak(page, "yes");
  expect(await page.evaluate(() => (window as any).hit)).toBe(1);
  await speak(page, "fly with my controls");
  await expect(page.locator("#hud.active")).toBeVisible();
});

test("“voice off” rests the voice, “voice on” wakes it, and the microphone state is always on screen", async ({ page }) => {
  await open(page, { narration: false });
  await expect(page.locator("#menubar")).toContainText("Mic off");
  await page.locator("#menubar").getByRole("button", { name: "Voice on" }).click();
  await expect(page.locator("#menubar")).toContainText("Listening", { timeout: 45_000 });
  await speak(page, "voice off");
  await expect(page.locator("#menubar")).toContainText("Voice resting");
  await speak(page, "play"); await speak(page, "two");
  expect(await game(page, (p) => p.screen)).toBe("menu");                                  // resting: nothing is pressed
  await speak(page, "voice on");
  await expect(page.locator("#menubar")).toContainText("Listening");
  await speak(page, "play");
  await expect(page.getByRole("heading", { name: "Play", exact: true })).toBeVisible();
  // A number while no numbers are shown: show them first. Then it presses exactly that one.
  await speak(page, "choose two");
  await expect(page.locator(".num").nth(1)).toHaveText("2");
  expect(await game(page, (p) => p.screen)).toBe("play");
  const label = await page.evaluate(() => { const a = (window as any).pankh, el = a.voiceItems()[1]; el.addEventListener("click", () => { (window as any).pressed = el.textContent; }); return el.textContent; });
  await speak(page, "number 2");
  expect(await page.evaluate(() => (window as any).pressed)).toBe(label);
  await speak(page, "go to the main menu");
  await expect(page.getByRole("heading", { name: "PANKH" })).toBeVisible();
});

test("one voice at a time: lines queue, never overlap, and can be skipped", async ({ page }) => {
  await open(page);
  const most = await page.evaluate(async () => {
    const w = window as any, n = w.pankh.narrator; let now = 0, max = 0; const live = new Set<HTMLAudioElement>();
    const play = HTMLAudioElement.prototype.play;
    HTMLAudioElement.prototype.play = function () { live.add(this); this.addEventListener("ended", () => live.delete(this)); return play.call(this); };
    const t = setInterval(() => { now = [...live].filter((a) => !a.paused && !a.ended).length; max = Math.max(max, now); }, 10);
    n.say("Look up", true); n.say({ en: "Look down" }, false); await new Promise((r) => setTimeout(r, 300)); n.say({ en: "Get ready" }, true); n.say({ en: "Double points!" }, false);
    await new Promise((r) => setTimeout(r, 2500)); clearInterval(t); return max;
  });
  expect(most).toBeLessThanOrEqual(1);
  await page.evaluate(() => { (window as any).pankh.say({ en: "Then I'll turn your best moves into your own flying controls. Let's begin!" }); });
  await page.getByRole("button", { name: "Skip what PANKH is saying" }).click();
  expect(await game(page, (p) => p.narrator.busy)).toBe(false);
});

test("switching voice off and on again while it is starting is not reported as a failure", async ({ page }) => {
  await open(page, { narration: false });
  const state = await page.evaluate(async () => {
    const a = (window as any).pankh;
    (window as any).SpeechRecognition = (window as any).webkitSpeechRecognition = undefined;      // as in PANKH.exe: no online fallback
    navigator.mediaDevices.getUserMedia = () => new Promise((_, no) => setTimeout(() => no(new Error("late")), 1500));   // a slow microphone
    const first = a.setVoiceControl(true); await new Promise((r) => setTimeout(r, 200));
    await a.setVoiceControl(false); const second = a.setVoiceControl(true);
    await first; const during = { on: a.s.voiceControl, toast: document.body.innerText.includes("could not start") };
    await second; return { during, after: a.s.voiceControl, said: document.body.innerText.includes("could not start: late") };
  });
  expect(state.during).toEqual({ on: true, toast: false });
  expect(state).toMatchObject({ after: false, said: true });     // a real failure still says why
});
