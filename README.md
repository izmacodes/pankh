# PANKH (पंख) — every person can fly

**PANKH is an AI-powered 3D flight game that works out what each player can move and builds the controls around them.**
Game for Good 2026 · CMRIT × Intel · Track 1 · PS02 *AccessQuest: Gaming Without Barriers*.

You guide a paper-kite bird through Indian skies. You collect diyas, free caged birds and fly through the lantern gate. No player has to fit a controller. A short **Ability Discovery** warm-up (about 45 seconds, or a relaxed pace with more time per move) measures which face movements this player can control reliably. It then maps them to steering and boost. Any movement works: a head turn, eyebrows, mouth, cheeks, a long blink or one eyebrow. A switch, voice, keyboard or audio-first play works too.
Face perception runs **on the device**: MediaPipe runs in the browser for the hosted link. On an Intel® Core™ Ultra laptop the **PANKH Edge Engine** runs the same networks through **OpenVINO™ on the NPU**.

| | |
|---|---|
| 🎮 Hosted game | `https://<your-render-app>.onrender.com` *(fill in after deploy)* |
| 🎬 Demo video | *(YouTube unlisted / Drive link)* |
| ⚡ Intel path | `engine/` — OpenVINO on NPU / GPU / CPU, live benchmark, motion-aware scheduler |


---

## Play in a minute

1. Open the link in Chrome or Edge and allow the camera. Video never leaves the device.
2. Press **✨ Discover my controls**. Sit back with your hands in your lap and try each move the bird asks for.
3. A **Your Controls** card appears, for example *Steer: Head turn · Height: Eyebrows · Boost: Long blink*. Press **Fly!**

Other ways to play (**Choose how to play**): head + long blink · eyes only · voice · one switch · keyboard/gamepad · audio-first.
In **Kite & Charkhi co-op**, one player steers the kite and the other holds the charkhi (height and boost). Each player uses their own channel.

Keys: arrows/WASD steer, Space boosts, P pauses, **E** opens the Engine panel, **Shift+C** toggles captions.
Every channel can pause: hold a switch for 1.5 s, say "pause", or hold your action signal for 2 s. If the camera loses your face for more than 1 s, the game pauses itself.

---

## What's inside

```
tools/voicepack/  voice-pack generator (Indic Parler-TTS + Whisper check) → game/public/voice/
game/     Vite + TypeScript + Three.js game (runs in any browser)
  src/adapt/     Ability Discovery, 1€ filter, range-of-motion calibration, deliberate-blink, DDA,
                 rest suggestions, motion-aware scheduler, switch scanning, personas
  src/input/     Intent Bus + providers: keyboard, gamepad, switch, voice, MediaPipe, Edge Engine
  src/core/      levels/spawner, pure game simulation, Three.js world & meshes
  src/audio/     procedural SFX + tanpura drone, HRTF spatial beacons, narrator
  src/ui/        screens, HUD, Engine panel, charts, settings, menu scanning
  tests/ e2e/    Vitest unit tests · Playwright browser smoke tests
server/   FastAPI + SQLAlchemy (PostgreSQL on Neon / SQLite locally) — serves /api and the built game
engine/   PANKH Edge Engine — Python + OpenVINO (NPU/GPU/CPU), Whisper via OpenVINO GenAI, bench, NNCF INT8
bench/    measured results only (CSV + charts produced by the benchmark scripts)
docs/     overview, requirements, architecture, API spec, testing, demo script
```

### Feature checklist (status as of 14 Dec 2026)

✅ = built and covered by automated tests · 🟡 = built, needs measurement on Intel hardware or testing with people · ⏳ = finals layer

| # | Feature | Status |
|---|---|---|
| 1 | 3D flight game: 4 skies (Dawn Fields no-fail tutorial, Festival City, Sankranti Skies kite festival, Monsoon Storm finale), diyas, rings, cages and flock, clouds, kite strings, gusts, lightning, lantern gate, stars, particles, procedural sound | ✅ (bot pilots finish all 4 skies in tests) · 🟡 FPS on Intel iGPU |
| 2 | **Ability Discovery** (8 prompts, 44.8 s standard / 67 s relaxed pace, moves announced before each “Now!”, live “I saw that!” feedback, 14 signals, Fisher F × repeatability × onset, independence check, greedy assignment, 3→2→1 signal degradation) + **Your Controls** card + override | ✅ algorithm tests · 🟡 at least 5 human testers |
| 3 | Head / face-signal control with personal range-of-motion calibration (1€ filter) and deliberate long-blink | ✅ · 🟡 blink detection rate on real recordings |
| 4 | Adaptive difficulty (target 70% success) with a visible **Assist meter**, lockable; adaptation chart on the results screen | ✅ bots at skill 0.3 / 0.6 / 0.9 |
| 5 | **OpenVINO Edge Engine**: NPU-first with per-model fallback, live device hot-switch, Engine panel, benchmark, motion-aware scheduler | ✅ verified on CPU · 🟡 **NPU numbers must be measured on Core Ultra** |
| 6 | One-switch scanning (lanes and menus) with adaptive scan speed | ✅ |
| 7 | Kite & Charkhi co-op (P1 steers, P2 height + boost, each on their own channel) | ✅ Intent Bus tests |
| 8 | Audio-first: HRTF spatial beacons, narration, captions for every sound | ✅ built · 🟡 eyes-closed run by a tester |
| 9 | Accessibility settings: contrast, colour-blind palette, text size, reduced motion, photosensitivity-safe lightning (on by default), speed 50–150%, aim assist, blink length, scan speed | ✅ |
| 10 | Backend: anonymous players, profiles, sessions, metrics, leaderboard ranked within one channel, caregiver report by share code, offline queue | ✅ 7 API tests + browser E2E |
| 11 | Voice: Whisper on OpenVINO GenAI (offline, EN + HI lexicon). Browser Web Speech is opt-in and labelled because it may be online | ⏳ needs Whisper export + mic test, accuracy unmeasured |
| 12 | Rest suggestions (control-signal amplitude drop → slow 15% + prompt). **Off by default and experimental; not a medical measure** | 🟡 claim only after a test log |
| 13 | INT8 quantisation with NNCF (`engine/quantize.py`) and an FP16-vs-INT8 benchmark row | ⏳ run on Intel hardware |
| 14 | **Recorded narration** — every spoken line pre-voiced by an Indian English speaker with AI4Bharat Indic Parler-TTS (Apache-2.0), each clip checked by transcribing it back with Whisper (no mumbles, cut-offs, mid-sentence pauses or distortion); clips play in a queue so no sentence is ever cut off; music ducks under the voice. Works offline and sounds the same on every PC | ✅ |
| 15 | Encouragement for every player: friendly cheers ("Shabash!"), comfort after bumps, a **sticker book** of 14 effort-based stickers, **festival postcards** after each sky, **My bird** colours and name | ✅ |
| 16 | 3D polish: two-jointed flapping wings, tail fan, ground shadow, lantern gate at the end of every sky, drifting clouds, camera banking, boost field-of-view and speed streaks; **Auto graphics quality** that starts light on Intel UHD/HD graphics and adapts to the frame rate | ✅ |

---

## Run locally

Prerequisites: Node 20+, Python 3.10–3.12 (64-bit), Git. On Windows use `.venv\Scripts\activate`.

```bash
git clone <repo> pankh && cd pankh
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r server/requirements.txt

# 1) game
cd game && npm ci && npm run build && cd ..

# 2) API + game on one port (SQLite by default)
uvicorn server.app.main:app --port 8000
# → http://localhost:8000   (API docs at /api/docs)
```

For development with hot reload, run `cd game && npm run dev` (http://localhost:5173). Vite proxies `/api` to `:8000`.

### Edge Engine (Intel showcase)

```bat
:: on the Intel Core Ultra laptop (install the latest Intel NPU + graphics drivers first;
:: Device Manager should show "Intel(R) AI Boost" under Neural processors)
pip install -r engine\requirements.txt
python -c "import openvino as ov; print(ov.Core().available_devices)"   :: expect ['CPU', 'GPU', 'NPU']
cd engine
python download_models.py                 :: MediaPipe bundle → OpenVINO IR (FP16 + FP32)
python download_models.py --whisper base  :: optional offline voice (needs: pip install "optimum[openvino]")
start_pankh.bat                           :: or: python main.py --device NPU [--voice]
```

Then open the game, press **E**, choose **Connect** and **Use Edge for face**. The panel shows the device the OpenVINO models compiled on, latency p50/p95, end-to-end p95, inference rate, inferences/min, engine CPU % and game FPS.
**Run benchmark** times every device and precision on the same frames and writes `bench/results.csv`.
For the hosted HTTPS game to reach the local engine, allow its origin: `set PANKH_HOSTED=https://<app>.onrender.com` before `start_pankh.bat`. (The engine binds to 127.0.0.1 and rejects other origins.)

```bash
python engine/bench.py --record 300      # record bench/clip.mp4 (look at the camera, move a little)
python engine/bench.py                   # CPU / GPU / NPU × FP16 / FP32 (/ INT8) → bench/results.csv + chart.png
python engine/bench.py --scheduler       # fixed 30 Hz vs motion-aware → bench/scheduler.csv
pip install nncf && python engine/quantize.py   # INT8 landmark model + agreement vs FP32
engine\build_exe.bat                     # optional PyInstaller one-folder Windows build
```

### Tests

```bash
cd game && npx vitest run                 # 43 unit tests: discovery, DDA, calibration, blink, scheduler, bus, game sim, voice commands, voice pack coverage
npx playwright install chromium && npx playwright test   # 4 browser smoke tests against the real API
cd .. && python -m pytest server/tests engine/tests      # 15 API + engine tests
```

---

## Deploy (free tiers)

1. **Neon**: create a project and copy the connection string.
2. **Render**: New → **Blueprint** → this repo (`render.yaml` builds the `Dockerfile`). In the dashboard set `DATABASE_URL` (Neon) and `ALLOWED_ORIGINS` (your Render URL). `TOKEN_SECRET` is generated for you.
3. Check `https://<app>.onrender.com/api/health` → `{"status":"ok","db":"ok"}`, then play the link on a different PC.

Without Docker, use a Render Python service. Build: `cd game && npm ci && npm run build && cd .. && pip install -r server/requirements.txt`. Start: `uvicorn server.app.main:app --host 0.0.0.0 --port $PORT`.

---

## Where the AI is (honest labels)

- **Neural, pretrained:** BlazeFace face detection, 478-point face mesh, 52 blendshapes (MediaPipe Face Landmarker, Apache-2.0). The browser runs them in WASM/WebGL. The Edge Engine runs them as OpenVINO IR on the NPU, GPU or CPU. Whisper speech commands run through OpenVINO GenAI.
- **Statistical / control-theoretic** (not "deep learning"): Ability Discovery scoring and assignment, range-of-motion calibration, 1€ filter, deliberate-blink timing, DDA, rest suggestions, motion-aware scheduling, scan timing.

**Privacy.** No camera frame or audio is stored or sent anywhere. The database holds a nickname and numeric play metrics only.
**Not a medical device.** PANKH makes play accessible and movement practice more engaging. Its metrics are informational.

## Credits

three.js (MIT) · MediaPipe Tasks Vision and Face Landmarker (Apache-2.0) · OpenVINO™, OpenVINO GenAI, NNCF, Optimum-Intel (Apache-2.0) · Whisper (MIT).
Research basis: ability-based design (Wobbrock et al., 2011), EAR blinks (Soukupová & Čech, 2016), the 1€ filter (Casiez et al., 2012), DDA (Hunicke, 2005), Camera Mouse (Betke et al., 2002). Full list in `docs/PROJECT_OVERVIEW.md`.
Team: *(names, roles)* · Licence: MIT.
