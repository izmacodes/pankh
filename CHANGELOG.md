# Changelog

## 1.2.0 (17 December 2026)

### Voice: no more echo loop
- **Cause:** the game forgot what the narrator had said before the recogniser delivered the last words. The echo was then treated as the player, answered with "Didn't catch that", and heard again.
- **Change:** the microphone is closed while the game speaks and for 300 ms after, in the browser, the offline model and the Edge Engine. Phrases that match the narrator's last lines are ignored. "Didn't catch that" is a caption, spoken at most once every 30 seconds. A name that is only similar is checked first: "Did you mean …? Say yes or no."
- **Tested:** `voice.spec.ts` (echo loop, "fly with my controls", yes and no) and `tests/voice.test.ts`.

### Controls found by Ability Discovery now steer
- **Cause:** there were several. The resting point followed a held movement, so a held turn faded to nothing. The move was announced during the rest, which spoiled the measurement. Anyone who started late was missed. A left/right signal could be given to height. The Edge Engine measured head turns with the opposite sign to the browser.
- **Change:** the resting point only moves while the player is still. The move is named when it is time to do it, and a late start counts. Dead zones, smoothing, hold times and pauses between actions are set from each player's own measurements. Both eyes must close for a long blink, where the set-up measured both.
- **Tested:** `tests/steering.test.ts` (11 tests; 9 failed before the change). In `channels.spec.ts` a simulated head turn moved the bird after 34 ms, and 15 seconds of drift, tracking noise and natural blinks caused no steering, boost or pause.
- **Please note:** controls that were discovered with the Edge Engine before this version can steer the wrong way. Run "Discover my controls" again.

### Eyes only
- Looking left and right now steers when the camera can tell the two apart. Otherwise lanes light up and a long blink chooses, as before.

### Guided start
- The bird explains what will happen, guides each move, reads the player's controls out and gives them ten seconds to practise with live meters. Everything is also written on screen and can be skipped.

### Challenge for up to four players
- "Add player", own controls for each, turns on the same sky, then a comparison of score, time, accuracy, reaction time and controls. Every flight goes to that player's report and the leaderboard, and syncs when online.
- **Tested:** `challenge.spec.ts` (two players with different controls) and `tests/match.test.ts`.

### Voice: key words in any phrasing
- "Next", "previous", "select", "back", "menu", "pause", "resume" and "skip" work inside everyday sentences ("can you go to the next one please"). Any other word in the sentence means it is not a command.
- "Two", "number 2" and "choose two" press button 2. If the numbers are not on screen yet, the game shows them first and asks again.
- "Voice off" rests the voice: the microphone then listens only for "voice on". The switch in Settings, the V key and the button turn the microphone off completely. The status bar always shows the microphone's state.
- One voice at a time. The Skip button or the X key stops the bird talking.
- **Tested:** `voice.spec.ts`, `tests/voice.test.ts`.

### More to play for
- Close calls give a bonus. Three power-ups: shield (one free bump), magnet and double points. Each has its own shape, sound and caption, and missing one costs nothing.
- Your best flight in each sky flies along as a ghost bird. In a Challenge, the players who already reached the gate fly along with their names, and a bar at the top shows who is in front. Both replay real flights and can be switched off in Settings.
- A daily challenge: one new track a day, the same for everyone, worked out without the internet. Two new stickers and two bird colours are rewards.
- The drum gets stronger with your streak and near the gate.
- **Tested:** `tests/fun.test.ts`, `challenge.spec.ts`, `progress.spec.ts`.

### Scanning and leaderboards
- **Cause:** the highlight kept moving while the player was holding a long blink, so the next button could be pressed. It now waits until the action is finished, in menus and in flight.
- **Cause:** the result screen waited for the server before showing the leaderboard, and a rank below ten was not shown. It now appears at once from this device, is updated in the background, and always includes your row.

### Look
- The golden wings, the centred title and the night sky are back on the home screen. The bird flies level, with both wings in view, and is no longer hidden behind buttons.
- Titles share one style on every screen. Status chips stay on one line and no longer cover buttons. Messages appear at the top right.
- The menu moves: two small birds fly alongside, kites sway, the bird leaves a trail of sparks, and cards and the logo animate gently. Reduced motion turns all of this off.

### Windows setup
- Batch files always keep Windows line endings, so they also work after a download from GitHub.
- `build_exe.bat` uses the project's own Python and stops with a message if a step fails.
- README commands are for the Windows Command Prompt, with system requirements and how to share PANKH.exe.
- **Known:** `npm audit` reports issues in electron-builder's own tools (used only to build PANKH.exe, not shipped in it) and one moderate issue in a package used by the voice library, which has no fix yet.
- Switching voice off or on again while it was still starting showed an empty error and could turn voice control off. Fixed. **Tested:** `voice.spec.ts`.

### Not tested
- Real faces, voices and hands; the tests use simulated input.
- PANKH.exe on Windows, and the Edge Engine on Intel CPU, GPU and NPU.

## 1.1.0 (17 December 2026)

Each entry gives the cause that was found, what changed, and how it was tested. What could not be tested is listed at the end.

### 1. Menu highlight moved by itself
- **Cause:** menu scanning switched itself on for anyone with a switch, eyes or one-signal setup, and a saved face profile started the camera without asking. Any head turn past a threshold moved the highlight, with no hold and no return to the middle.
- **Change:** nothing moves until the player chooses it. Menu scanning is an explicit setting. A head turn must be held and then brought back to the middle before the next step. A status bar always shows what controls the menus and has a one-press off button.
- **Tested:** `menus.spec.ts` waits a full minute twice, once as a new player and once with a still face in front of the camera. Nothing moves. Keyboard, scanning and pausing are tested in the same file.

### 2. Voice control
- **Cause:** only the browser's online speech service was used, which does not work inside PANKH.exe. The Edge Engine sent text only for flight commands. Loose matching pressed the wrong button, and "resume" could pause.
- **Change:** speech goes through Edge Engine Whisper, then an offline in-game model (Vosk, Indian English), then the browser service. A phrase must match a button's name. If two buttons fit, the game asks which one. "Show numbers" puts a number on every button. Added captions for what was heard, push to talk, a wake word ("Pankh"), and a 400 ms guard against repeats.
- **Tested:** `voice.spec.ts` and `tests/voice.test.ts`. Offline recognition was also tried with three synthetic Indian-English voices: 117 of 126 screen phrases were recognised exactly.

### 3. Home screen
- **Cause:** one long list of equal buttons.
- **Change:** one main action and four sections: Play, My Controls, My Progress, Settings & Intel. Back always goes up one level. Transitions respect Reduced motion.
- **Tested:** `screens.spec.ts` opens every screen at 1366×768 and 1920×1080 and checks for cut-off content and errors.

### 4. Every way to play
- **Cause:** calibrating one channel overwrote the others. A camera failure changed the player's channel to keyboard for good. Quick key taps were missed and releases drifted for 250 ms. Menus had no arrow-key or gamepad support. Sliders and lists could not be reached by switch or voice.
- **Change:** each channel keeps its own controls. A failed camera falls back for that flight only. All menus work with every input. New "Test my controls" card and practice sky.
- **Tested:** `channels.spec.ts` goes from the menu into a flight with keyboard, gamepad, head, eyes, one switch, voice and audio-first. Face input is simulated there.

### 5. Ability Discovery
- **Cause:** movement range was measured on one side and assumed equal on the other, and results were replaced by later calibration.
- **Change:** left and right are measured separately. Resting movement never steers. The measured controls are the ones used in flight. Fine-tune adjusts sensitivity, dead zone, hold time and strength on top of the measurement.
- **Tested:** `channels.spec.ts` runs the whole warm-up and then flies with the result. `tests/discovery.test.ts` and `tests/controls.test.ts`.

### 6. Goals and endings
- **Cause:** skies had no stated goal, and Free Flight never ended.
- **Change:** each sky has a goal (diyas, then rings or birds, then the gate), one star for each part, and one special moment. Free Flight ends when the player chooses and shows a summary. Diyas are now upright bowls; they were drawn upside down.
- **Tested:** `tests/bus_game.test.ts` has bots finish the skies. `progress.spec.ts` covers Free Flight.

### 7. Caregiver report
- **Cause:** the report needed the server, so an offline flight was missing. If the server had forgotten a player, unsent flights were deleted.
- **Change:** flights are saved on the device first and appear at once. They sync later, without duplicates. Export as PDF or CSV works offline. The score chart now shows a single flight properly.
- **Tested:** `progress.spec.ts`: offline flight, restart, sync, sending twice, both exports.

### 8. Same game, different bodies
- **Cause:** the cards showed simulated people as if they were players.
- **Change:** cards show the players on this device who agreed to it, and each can be removed. Simulated examples are on their own tab and labelled on every card.
- **Tested:** `progress.spec.ts`.

### 9. Leaderboards
- **Cause:** no own rank, no time periods, and any score was accepted.
- **Change:** only real synced flights. Your row and rank are highlighted, with Today, This week and All time. Unsent flights are marked "Not synced yet". The server refuses impossible scores.
- **Tested:** `progress.spec.ts` and `server/tests`.

### 10. Two-player co-op
- **Cause:** no check that both players' inputs worked, and choosing co-op replaced the player's own channel.
- **Change:** a lobby where each player tests their input, live indicators for both players, credit for each player's actions, and Swap roles.
- **Tested:** `coop.spec.ts`.

### 11. Everything else
- Every input can pause and resume. The game pauses if the face is lost.
- In high contrast, the main button was unreadable and is fixed.
- The Engine panel shows why a chip was not used.

### Privacy
- **Cause:** the MediaPipe library sent usage statistics (not images) to Google about once a minute.
- **Change:** this is removed when the game is built. The build stops if a library update changes that code.
- **Tested:** `privacy.spec.ts` failed before the change and passes after it. The packed desktop app made no outside connection in an offline run.

### Windows and the Edge Engine
- New `setup.bat` and `run.bat`.
- PANKH.exe has a name, version and icon, ports can be changed in `pankh-config.json`, and a second start shows the running game.
- The Edge Engine accepts the game from any local port. Each model uses the NPU, then the GPU, then the CPU, with a clear message if the graphics driver may be too old.

### Not tested
- **Windows:** `setup.bat`, `run.bat` and PANKH.exe have not been run on Windows yet. The packed game files were run on the development computer, which is not an Intel Windows PC.
- **Intel hardware:** no Intel GPU or NPU was available. The Edge Engine was run on a CPU only. Frame rate on UHD 620 and Iris Xe is not measured.
- **People:** no test with real faces or human voices for this version. Whisper in the Edge Engine was not run.
- **Voice limits:** "charkhi" and "Sankranti" are not in the offline model's vocabulary. While flying, say "stop listening" to turn voice off.
- **Hosted server:** the live server needs this version deployed before flights sync from it.
