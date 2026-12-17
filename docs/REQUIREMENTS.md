# Requirements (PRD summary) and where each is implemented

| ID | User story | Acceptance criteria | Priority | Implementation | Status |
|---|---|---|---|---|---|
| F0 | I sit down and the game works out how I can play | Discovery under 60 s (relaxed pace allows more time per move) → "Your Controls" card; works for 2 testers with different restricted movements; can be overridden | Must | `adapt/abilityDiscovery.ts`, `ui/screens.ts#discovery/controls` | ✅ 56 s; algorithm tested on 3 simulated bodies · 🟡 human testers |
| F1 | I can choose or change how I play | Manual choice works through every channel, including one key; remembered | Must | `screens.ts#manual`, `settings.ts`, `menuScanner.ts` | ✅ |
| F2 | Quick head calibration | ≤ 15 s; maps my range to full steer; recalibrates | Must | `screens.ts#calib` (12 s), `adapt/calibration.ts` (online percentiles) | ✅ |
| F3 | Head steering + long-blink boost | Natural blinks ignored (≥ 95%); deliberate blink fires within 600 ms | Must | `adapt/blink.ts` (400 ms default, adjustable 250–900 ms) | ✅ unit · 🟡 measure on recordings |
| F4 | One switch | Scanning mode completes level 1 | Must | `adapt/scanning.ts`, `providers/switchScan.ts` | ✅ (test bot completes L1 in scan mode) |
| F5 | 4 skies, score, stars | win / lose / no-fail, results screen with a festival postcard | Must | `core/levels.ts`, `core/game.ts`, `screens.ts#results` | ✅ |
| F6 | The game adapts to me | DDA adjusts speed and gaps; visible assist meter; can be locked | Must | `adapt/dda.ts`, HUD assist meter, Settings/Engine lock | ✅ |
| F7 | Progress saved | Anonymous profile; sessions and metrics in hosted DB; per-channel leaderboard | Must | `server/`, `api/client.ts` (offline queue) | ✅ |
| F8 | Voice | 8 English commands; ≥ 85% accuracy in a quiet room | Finals | `engine/speech.py`, `input/speechListener.ts`, `input/commandMatcher.ts` | 🟡 works offline in the game; 117/126 phrases with synthetic voices, human voices not measured |
| F9 | Low-vision play | Spatial beacons + narration; level 1 completed eyes-closed by a tester | Should | `audio/audio.ts` (HRTF), audio-first mode | 🟡 needs tester |
| F10 | Rest suggestions | When the mapped signal's controllability drops; enabled only after a test log | Could | `adapt/fatigue.ts` (off by default) | 🟡 |
| F11 | Caregiver view | Sessions, ROM trend, reaction trend | Could | `/api/reports/{code}`, `screens.ts#report` | ✅ |
| F12 | Judges see Intel performance | Engine panel: device, latency, FPS; CPU/GPU/NPU switch; bench | Finals-Must | `ui/enginePanel.ts`, `engine/main.py`, `engine/bench.py` | ✅ CPU-verified · 🟡 NPU numbers |
| F13 | Fly with my brother | Kite & Charkhi: P1 steers, P2 height and boost; shared score | Should | `IntentBus.coop`, `screens.ts#coop`, `CharkhiString` | ✅ |

## Non-functional requirements
- **Performance:** ≥ 50 FPS at 1080p on a Core Ultra iGPU (glow switches off automatically below 42 FPS); input-to-action latency < 100 ms on the Edge path, < 150 ms in the browser. *To be measured.*
- **Privacy:** no frame or audio leaves the device. The DB stores a nickname and numeric metrics only. The engine binds to 127.0.0.1 and checks the Origin.
- **Accessibility:** WCAG 2.1 AA aims for menus; keyboard-only menus; focus outlines; reduced motion; captions; 48 px+ targets; menus usable with one switch through scanning.
- **Reliability:** Edge Engine → browser AI → keyboard fallback; API down → flights wait on the device.
- **Out of scope:** email/password accounts, networked multiplayer, medical claims, mobile app.
