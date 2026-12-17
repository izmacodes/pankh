# Testing and validation

## Automated
Last full run: 18 December 2026, on the development computer, which is not an Intel Windows PC. The server and engine tests also pass on Python 3.11 with the newest library versions that a Windows setup installs (OpenVINO 2026.5). **These runs do not replace the Windows and Intel checks at the end of this page.**

| Suite | Command | Covers |
|---|---|---|
| Vitest (159) | `cd game && npx vitest run` | Difficulty, calibration, blinks, 1€ filter, scanning, scheduler, Ability Discovery on simulated bodies, fine-tune, voice matching, flight history and sync, bots finishing every sky, steering from raw signals, the Challenge comparison, power-ups, ghost birds, daily challenge |
| Playwright (45) | `cd game && npx playwright test` | Real browser and real API, see below |
| pytest server (12) | `python -m pytest server/tests` | Access checks, validation, flight sync without duplicates, impossible scores, leaderboard ranks and periods, reports, rate limit |
| pytest engine (15) | `python -m pytest engine/tests` | Blinks, head pose, scheduler, allowed origins, NPU → GPU → CPU order, driver message, voice commands |

Run `npm run build` in `game/` before Playwright: it tests the built game.

| Playwright file | Covers |
|---|---|
| `menus.spec.ts` | Two one-minute idle checks, keyboard, scanning, pausing from every input |
| `channels.spec.ts` | Each way to play from menu to flight; Ability Discovery to flight. Face input is simulated |
| `voice.spec.ts` | Button names, numbers, two possible buttons, repeats, no echo loop, yes/no check, resting and waking, one voice at a time, push to talk, wake word |
| `challenge.spec.ts` | Two players with different controls fly the same sky, the second against the first as a ghost bird, and get a comparison |
| `progress.spec.ts` | Offline report, sync, exports, leaderboard, player cards, Free Flight |
| `coop.spec.ts` | Ready check, roles, credits, swap |
| `screens.spec.ts` | Every screen at 1366×768 and 1920×1080 |
| `privacy.spec.ts` | No request to any other server while the camera AI runs |
| `smoke.spec.ts` | First flight, results, leaderboard, settings |

## Checked by hand on the development computer
- The packed desktop app with no server: menu, offline voice (synthetic speech), flight, results, saved report after a restart, no outside connections.
- The Edge Engine on CPU with a still image: connection from any local port, other sites cannot read it, a missing NPU is refused, benchmark.

## To do on the Intel Windows laptop
Not done yet. Nothing in this list has been verified.

Turn Wi-Fi off after `setup.bat`.

1. `setup.bat` finishes on a clean copy, and `run.bat` opens PANKH.exe.
2. Leave the menu alone for 60 seconds. Nothing moves.
3. Discover my controls with a real face, sit still for 30 seconds (nothing may light up), then fly Dawn Fields.
4. Fly once with head, eyes, one switch, voice, keyboard, gamepad and audio-first. Pause and resume each time.
5. Say "play", "my controls", "show numbers" and a number, with a real voice.
6. Play co-op with two people and swap roles. Then play Challenge with two people and check the comparison.
   Turn voice control on with the loudspeaker loud, say nonsense, and check that the bird does not answer itself.
7. Open the report and export the PDF. Turn Wi-Fi on and check it shows "Synced".
8. `run.bat engine`, press **E**, switch CPU, GPU and NPU, and run the benchmark (saved in `bench/results.csv`).
9. Copy only `PANKH.exe` to another Intel Windows PC and fly once. Close it, then start it again.
10. Note the game FPS in the Engine panel at 1366×768 and 1920×1080, with Reduced motion on and off.
