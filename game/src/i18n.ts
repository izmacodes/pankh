/**
 * Every line the narrator speaks (pre-recorded, Indian English voice) and the player-facing
 * on-screen text. Every spoken line is also shown as a caption.
 */
export type Lang = "en";
export const LANG_LABEL: Record<Lang, string> = { en: "English" };
export const LANG_BCP47: Record<Lang, string> = { en: "en-IN" };

type Line = Record<Lang, string>;
const L = (en: string): Line => ({ en });

export const T = {
  welcome: L("Welcome to Pankh. Let's fly!"),
  guideHello: L("Hello! I'm your bird. First, I'll learn how you like to move."),
  guideMoves: L("I'll ask for eight small moves. Try each one, then relax. If a move is hard, just wait for the next one."),
  guideResult: L("Then I'll turn your best moves into your own flying controls. Let's begin!"),
  guidePractice: L("Now try your controls for ten seconds."),
  autoHeight: L("I'll look after your height."),
  shieldGot: L("A shield! The next bump is free."),
  magnetGot: L("A magnet! The lamps come to you."),
  doubleGot: L("Double points!"),
  newBest: L("That is your best flight here so far!"),
  dailyDone: L("Daily challenge finished! Come back tomorrow for a new sky."),
  voicePaused: L("Voice control is resting. Say voice on to wake it."),
  nextPlayer: L("Next player, it's your turn!"),
  matchDone: L("Well flown, everyone! Here is how each of you did."),
  getReady: L("Get ready"),
  now: L("Now!"),
  relax: L("Relax"),
  calibRelax: L("Relax your face"),
  startingIn: L("Starting in {n}…"),
  noFace: L("I can't see your face — please move into the camera view"),
  sawIt: L("I saw that!"),
  discDone: L("Wonderful! Your controls are ready."),
  discNone: L("Let's try another way to play."),
  calibIntro: L("Quick setup. Follow my voice."),
  calibCentre: L("Look at the middle of the screen"),
  calibEyes: L("Look at the screen and relax your eyes"),
  calibDone: L("All set! I've learned your range of movement."),
  pause: L("Paused."),
  resume: L("Let's fly!"),
  faceLost: L("I can't see your face, so I paused. Come back into view to continue."),
  fail: L("Out of feathers. Rest a moment and try again — the sky will be gentler."),
  rest: L("You've been flying for a while. I've slowed the sky a little — take a rest whenever you like."),
  freed: L("A bird is free! It joins your flock."),
  newSticker: L("You earned a new sticker!"),
  howScan: L("Lanes light up one by one. Choose one with your signal."),
  howVoice: L("Say left, right or boost."),
  testVoice: L("Hello! I will guide your flight."),
  centreHead: L("Bring your head back to the middle to fly straight."),
  holdBoost: L("To boost, hold your move a little longer."),
  notUnderstood: L("Sorry, I didn't catch that. Say left, right, up, down, boost or pause."),
  navHelp: L("Didn't catch that. Say a button name, or say show numbers."),
  whichOne: L("Did you mean one of these? Say its number."),
  numbersOn: L("Say the number of the button you want."),
  practice: L("Try your controls. Each one lights up when you use it."),
  nearGate: L("The lantern gate is close!"),
  goalDiyas: L("You lit enough lamps! That's a star."),
  goalBirds: L("All your birds are free! That's a star."),
  goalRings: L("You flew through the wind rings! That's a star."),
  freeDone: L("What a lovely flight!"),
  restHint: L("You can rest, or redo your warm-up, from the pause menu."),
  howAudio: L("Follow the soft bell. A low buzz means danger: move away from it."),
  howCoop: L("Player one steers the kite. Player two lifts it and boosts."),
  voiceOn: L("Voice control is on. Say the name of any button."),
  voiceOff: L("Voice control is off."),
};

/** How each movement is explained once the warm-up has found it. */
export const STEER_SAY: Record<string, Line> = {
  headYaw: L("Turn your head to steer."), headRoll: L("Tilt your head to steer."), headPitch: L("Look up and down to steer."), gazeH: L("Look left and right to steer."),
  mouthShift: L("Move your mouth sideways to steer."), brows: L("Raise one eyebrow at a time to steer."), smiles: L("Smile to one side to steer."),
};
export const HEIGHT_SAY: Record<string, Line> = {
  headPitch: L("Look up to climb, and down to dive."), brow: L("Raise your eyebrows to climb, and relax to glide down."), jawOpen: L("Open your mouth to climb, and close it to glide down."),
  smile: L("Smile to climb, and relax to glide down."), other: L("Hold your second move to climb, and relax to glide down."),
};
export const ACTION_SAY: Record<string, Line> = {
  blink: L("Close your eyes for a moment to boost."), brow: L("Hold your eyebrows up to boost."), jawOpen: L("Hold your mouth open to boost."), smile: L("Hold a big smile to boost."), other: L("Hold your action move to boost."),
};

export const CHEERS: Line[] = [
  L("Shabash!"),
  L("Beautiful flying!"),
  L("You're soaring!"),
  L("Wonderful!"),
  L("Keep going, you're doing great!"),
];
export const COMFORT: Line[] = [
  L("Oops! That's okay — keep flying."),
  L("No worries, try the next one."),
];
export const COMPLETE: Line[] = [1, 2, 3].map((n) => L(`Lantern gate reached! ${n} ${n === 1 ? "star" : "stars"}.`));

/** Spoken at the start of each sky. */
export const GOAL_TEXT: Record<number, Line> = {
  1: L("Collect 25 diyas, fly through 3 rings, and reach the lantern gate."),
  2: L("Collect 30 diyas, free 3 birds, and reach the lantern gate."),
  3: L("Collect 30 diyas, free 3 birds, and reach the lantern gate."),
  4: L("Collect 40 diyas, free 4 birds, and reach the lantern gate."),
};
/** Spoken when a sky's signature moment begins. */
export const MOMENT_TEXT: Record<string, Line> = {
  "Sunrise ribbon": L("The sunrise ribbon! Follow the lamps through every ring."),
  "Kite-string slalom": L("Kite-string slalom! Weave left and right through the gaps."),
  "Friendly-kite escort": L("Friendly kites are here! Let them show you the way."),
  "Lightning lanes": L("Lightning lanes! Stay out of the glowing columns."),
};

/** Discovery prompts: [first move, second move] per prompt id. */
export const PROMPT_TEXT: Record<string, [Line, Line]> = {
  eyes: [L("Eyes only: look left"), L("Eyes only: look right")],
  turn: [L("Turn your head left"), L("Now turn right")],
  nod: [L("Look up"), L("Now look down")],
  brows: [L("Raise your eyebrows"), L("Once more — eyebrows up")],
  mouth: [L("Open your mouth"), L("Open it again")],
  smile: [L("Give a big smile"), L("Smile again")],
  side: [L("Move your mouth to the left"), L("Now to the right")],
  blink: [L("Close your eyes and hold"), L("Close them once more")],
};

export const LEVEL_TEXT: Record<number, { name: Line; sub: Line; postcard: Line }> = {
  1: {
    name: L("Dawn Fields"),
    sub: L("Learn to fly — you can't fail here"),
    postcard: L("At dawn, farmers light diyas in the fields to welcome the sun. Your flight lit up the whole valley!"),
  },
  2: {
    name: L("Festival City"),
    sub: L("Rooftops, kite strings and caged birds"),
    postcard: L("On Diwali night, every rooftop in the city glows with lamps. The birds you freed are singing over the streets!"),
  },
  3: {
    name: L("Sankranti Skies"),
    sub: L("The kite festival — fly with friendly kites"),
    postcard: L("On Makar Sankranti, families fly kites from their rooftops and share til-gud sweets. Today, you flew with them!"),
  },
  4: {
    name: L("Monsoon Storm"),
    sub: L("Wind gusts and lightning — the grand finale"),
    postcard: L("The monsoon brings rain to every field and river. You flew bravely through the storm — the farmers are smiling!"),
  },
};

/** Tutorial lines, keyed by the English text used in levels.ts. */
export const TUTORIAL_TEXT: Record<string, Line> = {
  "Steer toward the glowing diyas to collect them": L("Steer toward the glowing diyas to collect them"),
  "Fly through the wind rings — boost inside them for bonus points": L("Fly through the wind rings — boost inside them for bonus points"),
  "Storm clouds ahead — steer around them": L("Storm clouds ahead — steer around them"),
  "Reach the lantern gate!": L("Reach the lantern gate!"),
  "Free the caged birds — they join your flock and pull diyas closer": L("Free the caged birds — they join your flock and pull diyas closer"),
  "Watch for kite strings — fly through the gap": L("Watch for kite strings — fly through the gap"),
  "Friendly kites fill the sky — follow their trail of diyas": L("Friendly kites fill the sky — follow their trail of diyas"),
  "Wind gusts push you sideways — lean against them": L("Wind gusts push you sideways — lean against them"),
};

export const completeLine = (stars: number): Line => COMPLETE[Math.max(1, Math.min(3, stars)) - 1];

export function tr(line: Line, lang: Lang, vars: Record<string, string | number> = {}): string {
  return Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), line[lang] ?? line.en);
}

export const pick = <X,>(arr: X[]) => arr[Math.floor(Math.random() * arr.length)];

/** Sticker names and descriptions. */
export const STICKER_TEXT: Record<string, { name: Line; desc: Line }> = {
  discovery: { name: L("I know my moves"), desc: L("Finished Ability Discovery") },
  daily: { name: L("Today's flyer"), desc: L("Finished a daily challenge") },
  streak3: { name: L("Three-day streak"), desc: L("Finished the daily challenge three days in a row") },
  first: { name: L("First flight"), desc: L("Finished any sky") },
  lamp50: { name: L("Lamp lighter"), desc: L("Collected 50 diyas") },
  lamp250: { name: L("Festival of lights"), desc: L("Collected 250 diyas") },
  friend: { name: L("Bird friend"), desc: L("Freed a caged bird") },
  flock: { name: L("Flock leader"), desc: L("Freed 10 birds in total") },
  combo10: { name: L("Smooth glider"), desc: L("Collected 10 diyas in a row") },
  light: { name: L("Feather-light"), desc: L("Finished Festival City or a later sky without a bump") },
  stars3: { name: L("Star flyer"), desc: L("Earned 3 stars") },
  kites: { name: L("Kite friend"), desc: L("Finished Sankranti Skies") },
  storm: { name: L("Storm rider"), desc: L("Finished Monsoon Storm") },
  explorer: { name: L("Sky explorer"), desc: L("Finished all four skies") },
  team: { name: L("Kite and Charkhi"), desc: L("Finished a co-op flight") },
  calm: { name: L("Peaceful skies"), desc: L("Flew 5 minutes in Free Flight") },
};

/** Captions for sound effects (so the screen never mixes languages). */
export const SFX: Record<string, Line> = {
  chime: L("chime — diya collected"),
  ring: L("whoosh — wind ring"),
  ringBoost: L("whoosh — boosted ring bonus!"),
  free: L("chirp chirp — a bird is free!"),
  hit: L("thud — bumped a storm cloud"),
  string: L("twang — tangled in a kite string"),
  boost: L("swoosh — boost!"),
  thunder: L("rumble — thunder"),
  gustL: L("wind gust pushing you left"),
  gustR: L("wind gust pushing you right"),
  gate: L("fanfare — lantern gate reached!"),
  warmup: L("chime — warm-up complete"),
  fail: L("soft tones — out of feathers"),
  goal: L("bells — goal reached, one star"),
  bolt: L("crackle — caught by a lightning lane"),
  close: L("whoosh — that was close!"),
  shield: L("chime — shield: the next bump is free"),
  magnet: L("chime — magnet: diyas come to you"),
  double: L("chime — double points for ten seconds"),
  shielded: L("ting — your shield took the bump"),
};

/** Stable key of a recorded voice clip: FNV-1a hash of "lang|text". */
export function voiceKey(lang: Lang, text: string): string {
  let h = 0x811c9dc5;
  const s = `${lang}|${text}`;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

/** Every line the narrator can speak — the voice pack is generated from this list. */
export function allSpokenLines(): Line[] {
  const spoken = Object.entries(T).filter(([k]) => !["startingIn", "now", "sawIt", "getReady", "relax"].includes(k)).map(([, v]) => v);
  return [
    ...spoken, ...Object.values(STEER_SAY), ...Object.values(HEIGHT_SAY), ...Object.values(ACTION_SAY), ...CHEERS, ...COMFORT, ...COMPLETE,
    ...Object.values(PROMPT_TEXT).flat(),
    ...Object.values(LEVEL_TEXT).flatMap((x) => [x.name, x.sub, x.postcard]),
    ...Object.values(TUTORIAL_TEXT), ...Object.values(GOAL_TEXT), ...Object.values(MOMENT_TEXT),
    ...Object.values(STICKER_TEXT).map((x) => x.name),
  ];
}

export type { Line };

/** On-screen text for the player-facing screens (technical screens stay in English). */
export const UI = {
  tagline: L("The game that learns your body. Sit back — PANKH discovers what you can move and builds the controls around you."),
  discover: L("Discover my controls"),
  discoverSub: L("A short warm-up flight · your camera stays on this device"),
  flyMine: L("Fly with my controls"),
  choose: L("Choose how to play"),
  chooseSub: L("Head · eyes · voice · one switch · keys · audio-first"),
  coop: L("Kite & Charkhi co-op"),
  coopSub: L("One steers, one holds the string — win together"),
  journey: L("Journey"),
  playingWith: L("Playing with"),
  myBird: L("My bird"),
  stickers: L("Sticker book"),
  stickersOf: L("{n} of {m} stickers"),
  bodies: L("Same game, different bodies"),
  guideSkip: L("Skip introduction"),
  bodiesSub: L("The real controls of the players on this device"),
  leaderboards: L("Leaderboards"),
  leaderSub: L("Fair: ranked per control channel"),
  settings: L("Settings & accessibility"),
  settingsSub: L("Voice, language, text size, contrast, speed…"),
  engine: L("Intel Engine panel"),
  report: L("Caregiver progress report"),
  about: L("About PANKH & privacy"),
  back: L("Back"),
  // how to play
  everyChannel: L("Every action works through every channel. You can change this any time."),
  chHead: L("Head + long blink"),
  chHeadSub: L("Steer with small head turns; boost with a long blink (short setup)"),
  chEyes: L("Eyes only"),
  chEyesSub: L("Look left and right to steer. If that's hard, lanes light up and a long blink chooses"),
  chVoice: L("Voice"),
  chSwitch: L("One switch"),
  chSwitchSub: L("Any key, mouse, touch or gamepad button · hold to pause"),
  chKeys: L("Keyboard / gamepad"),
  chKeysSub: L("Arrows or WASD + Space · stick + A"),
  chAudio: L("Audio-first"),
  chAudioSub: L("3D sound beacons + narration — playable with your eyes closed"),
  // discovery
  discTitle: L("Ability Discovery"),
  discAbout: L("In about {s} seconds the bird will ask you to try 8 small moves. PANKH watches which ones you can do comfortably and builds your controls from them."),
  tipLight: L("Light on your face; avoid a bright window behind you"),
  tipCam: L("Camera at eye level, about an arm's length away"),
  tipRelax: L("If a move is hard, just stay relaxed. That's fine!"),
  tipPrivate: L("The video stays on this device; nothing is recorded"),
  paceStd: L("Standard pace"),
  paceRelaxed: L("Relaxed pace (more time per move)"),
  ready: L("I'm ready — start"),
  sees: L("What PANKH sees: 14 face signals"),
  seesNote: L("Bars show movement away from your resting face. The outlined bars are the ones this move asks for."),
  moveOf: L("Move {n} of {m}"),
  // controls card
  yourControls: L("Your Controls"),
  fly: L("Fly!"),
  redo: L("Redo warm-up"),
  adjust: L("Adjust controls"),
  // levels
  chooseSky: L("Choose a sky"),
  free: L("Free Flight"),
  challenge: L("Challenge"),
  modeJourney: L("Journey: difficulty adapts to keep you at about 70% success."),
  modeFree: L("Free Flight: no fail and no gate. Fly as long as you like, then pause and choose Finish flight."),
  modeChallenge: L("Challenge: fixed difficulty, ranked against players using the same channel."),
  best: L("Best score"),
  // pause / hud / results
  paused: L("Paused"),
  where: L("Where did you go?"),
  resumeHow: L("Choose Resume with your own controls, or say “resume”."),
  faceGone: L("I can't see your face. Come back into view and the game resumes by itself."),
  resume: L("Resume"),
  restart: L("Restart sky"),
  quit: L("Quit to menu"),
  finish: L("Finish flight"),
  pause: L("Pause"),
  assist: L("ASSIST"),
  noFail: L("practice — no fail"),
  boostReady: L("boost ready"),
  boostCharging: L("boost recharging…"),
  boosting: L("BOOST!"),
  laneLit: L("{lane} lane is lit — press to choose"),
  laneL: L("Left"), laneM: L("Middle"), laneR: L("Right"),
  complete: L("{sky} complete!"),
  outOfFeathers: L("Out of feathers"),
  postcardFrom: L("Postcard from {sky}"),
  next: L("Next sky →"),
  again: L("Fly again"),
  tryAgain: L("Try again"),
  menu: L("Menu"),
  score: L("score"), diyas: L("diyas"), birdsFreed: L("birds freed"),
  rings: L("wind rings"), combo: L("best streak"), time: L("flight time"),
  adapted: L("How the game adapted to you"),
  // stickers / bird
  collected: L("{n} of {m} collected · {d} diyas lit · {f} birds freed"),
  notYet: L("Not yet"),
  birdNote: L("Choose your colours — your bird shows them right away."),
  name: L("Name"),
  noAI: L("No camera AI in use"),
  notSeen: L("Didn't see that one — try a slightly bigger move, or just relax"),
};

/** Labels used on the "Your Controls" card. */
export const SIGNAL_TEXT: Record<string, Line> = {
  headYaw: L("Head turn"), headPitch: L("Head nod"), headRoll: L("Head tilt"),
  browUp: L("Eyebrows"), browOuterL: L("Left eyebrow"), browOuterR: L("Right eyebrow"),
  jawOpen: L("Mouth open"), mouthShift: L("Mouth sideways"),
  smileL: L("Smile (left)"), smileR: L("Smile (right)"),
  cheekPuff: L("Cheek puff"), gazeH: L("Eyes left/right"),
  blinkL: L("Long blink (left eye)"), blinkR: L("Long blink"),
};
export const ROLE_TEXT: Record<string, Line> = {
  "Steer ←→": L("Steer ←→"), Height: L("Height"), Boost: L("Boost"),
  Steer: L("Steer"), "Choose lane": L("Choose lane"),
  Automatic: L("Automatic"), "Lanes light up in turn": L("Lanes light up in turn"),
  " (hold to climb)": L(" (hold to climb)"),
};
export const MODE_TEXT: Record<string, Line> = {
  full3d: L("Full 3D flight"), lanes2d: L("2D lanes · automatic height"),
  scan: L("One-signal scanning"), none: L("No reliable face signal"),
};
export const CHANNEL_TEXT: Record<string, Line> = {
  face: L("Face (discovered)"), head: UI.chHead, eyes: UI.chEyes, voice: UI.chVoice,
  switch: UI.chSwitch, keys: UI.chKeys, audio: UI.chAudio, coop: UI.coop,
};

export const BODIES_TEXT = {
  intro: L("These are simulated warm-up recordings (with sensor noise) run through the real Ability Discovery algorithm — the same code that runs on your camera. Each body gets a different, complete control scheme."),
  rerun: L("Re-run with new noise"),
  tryIt: L("Try it with your body"),
  personas: [
    { name: L("Arjun, 14"), desc: L("Cerebral palsy, limited hand control, good head control. Mouth open is reliable; blinks are not.") },
    { name: L("Neck held still"), desc: L("Cannot turn the head (for example after a spinal injury), but face muscles work: mouth sideways, eyebrows, cheeks, long blinks.") },
    { name: L("One eyebrow"), desc: L("Very limited movement — only the left eyebrow lifts reliably.") },
  ],
};
