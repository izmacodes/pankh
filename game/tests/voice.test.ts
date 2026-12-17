import { describe, expect, it } from "vitest";
import { afterWakeWord, clean, CommandGate, grammarFor, keyword, matchSpoken, numberWords, soundsLikeNarrator, spokenNumber } from "../src/input/commandMatcher";
import { SpeechGate, WordTracker } from "../src/input/speechListener";
import { matchCommand } from "../src/input/voiceCommands";
import { VoiceProvider } from "../src/input/providers/voice";

// Every label of every screen, as a player reads it. Alternatives after "|" are the data-say short forms.
const SCREENS: Record<string, string[]> = {
  home: ["Discover my controls", "Play", "My Controls", "My Progress", "Settings & Intel", "Playing as Kite-1234 · change player|change player|players"],
  homeReturning: ["Continue: Dawn Fields|continue|play", "Play", "My Controls", "My Progress", "Settings & Intel"],
  play: ["Back", "Journey", "Free Flight", "Challenge", "Kite & Charkhi co-op|co op|coop|two players|kite", "My bird"],
  myControls: ["Back", "Discover my controls", "Choose how to play", "Test my controls", "Fine-tune", "Voice control: off|voice control|voice"],
  progress: ["Back", "Caregiver progress report|report|caregiver report", "Leaderboards|leaderboard", "Sticker book|stickers", "Same game, different bodies|different bodies|same game"],
  system: ["Back", "Settings & accessibility|settings|accessibility", "Intel Engine panel|engine panel|engine", "About PANKH & privacy|about"],
  levels: ["Back", "Journey", "Free Flight", "Challenge", "Dawn Fields", "Festival City", "Sankranti Skies", "Monsoon Storm"],
  choose: ["Back", "Head + long blink|head", "Eyes only|eyes", "Voice", "One switch|switch", "Keyboard / gamepad|keyboard|gamepad", "Audio-first|audio"],
  practice: ["Back", "Practise again", "Fly!|fly", "Practice sky"],
  discovery: ["Back", "Standard pace", "Relaxed pace (more time per move)", "I'm ready — start"],
  coop: ["Back", "Face", "Keys A / D", "Gamepad", "One switch", "Voice", "Choose a sky together|choose a sky|start"],
  results: ["Next sky|next sky", "Play again|play again", "Open full report|report|full report", "Menu"],
  paused: ["Resume", "Restart sky|restart", "Intel Engine panel|engine panel", "Quit to menu|quit"],
  settings: ["Back", "Seeing", "Hearing", "Moving", "Voice", "Engine & privacy", "High contrast", "Colour-blind-safe palette", "Less text size", "More text size", "Reduced motion", "Camera shake"],
  leaderboard: ["Back", "Dawn Fields", "Festival City", "Sankranti Skies", "Monsoon Storm", "Today", "This week", "All time", "Head + blink", "Eyes only", "Voice", "One switch", "Audio-first"],
};
const names = (l: string) => l.split("|");
const CHATTER = ["what a lovely day", "banana sandwich", "hello there how are you", "thank you very much", "can you pass the water", "what time is it", "good morning everyone", "where is my phone", "it is raining", "she said yes to him", "oh no"];

describe("spoken button names", () => {
  for (const [screen, labels] of Object.entries(SCREENS)) {
    const list = labels.map(names);
    it(`${screen}: every name presses its own button and no other`, () => {
      labels.forEach((l, i) => names(l).forEach((n, k) => {
        const m = matchSpoken(n, list), shared = list.filter((o) => o.some((x) => clean(x) === clean(n))).length > 1;
        if (shared) expect(m.kind, n).toBe("ambiguous");                          // two buttons with one name: ask
        else if (k > 0 || m.kind !== "global") expect(m, `${n} on ${screen}`).toEqual({ kind: "click", index: i });
      }));
    });
    it(`${screen}: conversation presses nothing`, () => { for (const c of CHATTER) expect(matchSpoken(c, list).kind, `"${c}" on ${screen}`).toBe("none"); });
  }
  it("small mishearings still work, a different word does not", () => {
    const l = SCREENS.levels.map(names);
    expect(matchSpoken("festivel city", l)).toEqual({ kind: "click", index: 5 });
    expect(matchSpoken("moonsoon storm", l)).toEqual({ kind: "click", index: 7 });
    expect(matchSpoken("festive kitty", l).kind).toBe("none");
    expect(matchSpoken("fry", SCREENS.practice.map(names)).kind).toBe("none");      // one letter from "fly"
    expect(matchSpoken("plate", SCREENS.home.map(names)).kind).toBe("none");
  });
  it("a word shared by several names asks instead of guessing", () => {
    expect(matchSpoken("controls", SCREENS.myControls.map(names)).kind).toBe("ambiguous");
    expect(matchSpoken("kite", [["Red kite"], ["Blue kite"]])).toMatchObject({ kind: "ambiguous", a: 0, b: 1 });
    expect(matchSpoken("please open my bird", SCREENS.play.map(names))).toEqual({ kind: "click", index: 5 });
  });
  it("global words work everywhere and never beat a button with that exact name", () => {
    expect(matchSpoken("show numbers", SCREENS.home.map(names))).toEqual({ kind: "global", name: "showNumbers" });
    expect(matchSpoken("go back", SCREENS.levels.map(names))).toEqual({ kind: "global", name: "back" });
    expect(matchSpoken("resume", SCREENS.paused.map(names))).toEqual({ kind: "click", index: 0 });
  });
  it("numbers: words, digits and their sound-alikes, 1 to 99", () => {
    for (let n = 1; n < 100; n++) { expect(spokenNumber(numberWords(n))).toBe(n); expect(spokenNumber(String(n))).toBe(n); }
    expect([spokenNumber("number four"), spokenNumber("for"), spokenNumber("too"), spokenNumber("fourteen kites")]).toEqual([4, 4, 2, null]);
  });
  it("the offline vocabulary holds every name on screen", () => {
    const g = grammarFor(SCREENS.progress.map(names), 5);
    for (const n of ["leaderboards", "report", "same game different bodies", "five", "show numbers", "[unk]"]) expect(g).toContain(n);
  });
  it("wake word: only what follows it counts", () => {
    expect(afterWakeWord("pankh play")).toBe("play"); expect(afterWakeWord("punk")).toBe(""); expect(afterWakeWord("play")).toBeNull();
  });
});

describe("flight commands by voice", () => {
  it("near words are not commands", () => { for (const w of ["what", "lets", "light", "dough", "paws", "boots", "app"]) expect(matchCommand(w), w).toBeNull(); });
  it("the same command within 400 ms counts once; another command is immediate", () => {
    const g = new CommandGate(400);
    expect([g.accept("left", 0), g.accept("left", 399), g.accept("right", 400), g.accept("left", 401), g.accept("left", 802)]).toEqual([true, false, true, true, true]);
  });
  it("each word is one step for the right player", () => {
    const v = new VoiceProvider(2), got: any[] = []; v.onIntent((i) => got.push(i));
    v.hear("up", 0); v.hear("boost", 500); v.hear("pause", 1000); v.hear("resume", 1500);
    expect(got.map((i) => [i.step, i.action, i.pause, i.player])).toEqual([[[0, 1], false, false, 2], [undefined, true, false, 2], [undefined, false, true, 2]]);
  });
  it("a growing transcript gives each word once", () => {
    const t = new WordTracker();
    const out = [["left", false], ["left", false], ["left right", false], ["left right", false], ["left right", true]].flatMap(([x, f]) => t.feed(x as string, f as boolean));
    expect(out).toEqual(["left", "right"]);
  });
});

describe("speech gate", () => {
  const block = (a: number) => Float32Array.from({ length: 1600 }, (_, i) => a * Math.sin(i / 3));
  it("sends only speech, with its first sounds, and says when the phrase ends", () => {
    const g = new SpeechGate(); let sent = 0, ended = 0;
    const feed = (a: number, n: number) => { for (let i = 0; i < n; i++) { const r = g.push(block(a)); sent += r.blocks.length; ended += +r.ended; } };
    feed(0.002, 50); expect(sent).toBe(0);
    feed(0.2, 5); expect(sent).toBe(5 + 3);              // three blocks of lead-in
    feed(0.002, 7); expect(ended).toBe(1);
    feed(0.002, 30); expect(sent).toBe(15);
  });
  it("learns a constant fan noise and still hears speech over it", () => {
    const g = new SpeechGate(); for (let i = 0; i < 900; i++) g.push(block(0.03));
    let sent = 0; for (let i = 0; i < 50; i++) sent += g.push(block(0.03)).blocks.length;
    expect(sent).toBe(0); expect(g.push(block(0.25)).blocks.length).toBeGreaterThan(0);
  });
});

describe("the narrator is never taken for the player", () => {
  const lines = ["Didn't catch that. Say a button name or say show numbers."];
  it("drops whole and partial echoes of the last lines", () => {
    for (const t of ["didn't catch that say a button name or say show numbers", "say a button name or say show", "catch that say a button name"]) expect(soundsLikeNarrator(t, lines), t).toBe(true);
  });
  it("keeps what players really say", () => { for (const t of ["show numbers", "play", "my controls", "go back", "dawn fields"]) expect(soundsLikeNarrator(t, lines), t).toBe(false); });
  it("asks before pressing when a name is only similar", () => { expect(matchSpoken("elephant parody", [["Elephant parade"], ["Back"]]).kind).toBe("confirm"); });
});

describe("key words in any phrasing", () => {
  it("numbers", () => { for (const t of ["two", "number 2", "choose two", "press number two please", "can you open button 2", "select to"]) expect(spokenNumber(t), t).toBe(2); expect(spokenNumber("two players")).toBeNull(); });
  it("next, previous, select, back, menu, pause, resume, skip", () => {
    const say: Record<string, string> = { "go to the next one please": "next", "can you go to the previous one": "previous", "please select this one": "select", "take me back": "back", "go to the main menu": "menu", "could you pause the game": "pause", "i want to resume now": "resume", "skip that please": "skip" };
    for (const [t, k] of Object.entries(say)) { expect(keyword(t), t).toBe(k); expect(matchSpoken(t, [["Journey"], ["Free Flight"]]), t).toEqual({ kind: "global", name: k }); }
  });
  it("everyday talk is not a key word", () => { for (const t of [...CHATTER, "my back hurts", "what is on the menu today", "he went back to school", "next week is busy"]) expect(keyword(t), t).toBeNull(); });
});
