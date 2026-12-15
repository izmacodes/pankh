# PANKH — every person can fly

**PANKH is an AI-powered 3D flight game that works out what each player can move and builds the controls around them.**
Game for Good 2026 · CMRIT × Intel · Track 1 · PS02 *AccessQuest: Gaming Without Barriers*.

You guide a paper-kite bird through Indian skies, collecting diyas, freeing caged birds and flying through the lantern gate. No player has to fit a controller. A short **Ability Discovery** warm-up (about 45 seconds, or a relaxed pace with more time per move) measures which face movements each player controls reliably and maps them to steering and boost. Any movement works: a head turn, eyebrows, mouth, cheeks, a long blink, or a single eyebrow. One switch, voice, keyboard/gamepad and audio-first play work too.

Face perception runs **on the device**. In the browser it uses MediaPipe; on an Intel PC the **PANKH Edge Engine** runs the same networks with **OpenVINO™** on the CPU, integrated GPU or Core™ Ultra NPU.

| | |
|---|---|
| Play online | https://pankh-m6b3.onrender.com/ |
| Windows app | `PANKH.exe` (portable, no install) — build it with `desktop/` (see below) |
| Source | https://github.com/izmacodes/pankh |

---

## How to play

1. Open the game in Chrome or Edge (or run `PANKH.exe`) and allow the camera. Video never leaves the device.
2. Press **Discover my controls**, sit back with your hands in your lap and try each move the bird asks for.
3. A **Your Controls** card appears, for example *Steer: Head turn · Height: Eyebrows · Boost: Long blink*. Press **Fly!**

Other ways to play (**Choose how to play**): head + long blink · eyes only · voice · one switch · keyboard/gamepad · audio-first.
In **Kite & Charkhi co-op**, one player steers the kite and the other holds the charkhi (height and boost), each with their own input.

Keys: arrows/WASD steer, Space boosts, P pauses, **E** opens the Intel Engine panel, **Shift+C** toggles captions.
Every input can pause: hold a switch for 1.5 s, say "pause", or hold your action signal for 2 s. If the camera loses your face for more than a second, the game pauses itself.

## Features

- **4 skies:** Dawn Fields (practice, no fail), Festival City, Sankranti Skies (kite festival) and Monsoon Storm (finale), with diyas, wind rings, caged birds that join your flock, storm clouds, kite strings, gusts, lightning (photosensitivity-safe by default) and a lantern gate.
- **Ability Discovery:** 8 prompts announced before each "Now!", live "I saw that!" feedback, 14 face signals scored by controllability (Fisher ratio), repeatability, onset speed and independence; automatic fallback from full 3D to 2D lanes to one-signal scanning.
- **Hands-free everywhere:** your face movements also drive the menus (turn to move the highlight, your action to choose), and **voice control** lets you say any button's name, "next", "select", "back", and "left / right / boost / pause" while flying.
- **Kind coaching:** the game tells you when a movement isn't working ("I didn't see that one — try a slightly bigger move", "Bring your head back to the middle to fly straight", "To boost, hold your move a little longer", "Sorry, I didn't catch that…").
- **Privacy preview:** the camera image is never shown — only a glowing dot outline of your face.
- **Personal calibration:** range-of-motion learning, 1€ filtering and deliberate long-blink detection that ignores natural blinks.
- **Adaptive difficulty:** keeps each player near 70% success, shown as an Assist meter, with a chart of how the game adapted on the results screen.
- **Accessible by design:** one-switch scanning for lanes and menus, 3D sound beacons and narration for audio-first play, captions for every sound, high contrast, colour-blind palette, text size, reduced motion, game speed 50–150%, aim assist.
- **Recorded narration:** every spoken line is pre-recorded with an Indian English voice (AI4Bharat Indic Parler-TTS) and quality-checked by transcribing it back with Whisper. Sentences play in a queue, so none are cut off, and the music dips under the voice.
- **Encouragement:** friendly cheers, a sticker book of 14 effort-based stickers, a festival postcard after each sky, and a customisable bird.
- **Fair leaderboards:** players are ranked only against others using the same input; a caregiver progress report is available by share code.
- **Intel Edge Engine:** OpenVINO inference on CPU / GPU / NPU with per-model fallback, live device switching, an on-device benchmark, a motion-aware scheduler (10/20/30 Hz) and optional offline Whisper voice commands.
- **Smooth on modest laptops:** graphics quality starts lighter on Intel UHD/HD graphics and adapts to the frame rate.

## Project structure

```
game/      Vite + TypeScript + Three.js game
  src/adapt/   Ability Discovery, calibration, 1€ filter, blink detection, DDA, scanning, scheduler
  src/input/   Intent Bus + providers: keyboard, gamepad, switch, voice, MediaPipe, Edge Engine
  src/core/    levels, game simulation, 3D world and models
  src/audio/   sound effects, ambient drone, spatial beacons, narrator
  src/ui/      screens, HUD, Engine panel, settings
  public/voice/  recorded narration clips + quality report
server/    FastAPI + SQLAlchemy API (PostgreSQL or SQLite); also serves the built game
engine/    PANKH Edge Engine: Python + OpenVINO, benchmark, INT8 quantisation, Whisper voice
desktop/   Windows desktop app (Electron) → PANKH.exe
tools/voicepack/  narration generator (Indic Parler-TTS + Whisper check)
docs/      overview, requirements, architecture, API specification, testing
```

## Run locally

Requirements: Node.js 20+, Python 3.10–3.12 (64-bit), Git.

```bash
git clone https://github.com/izmacodes/pankh.git && cd pankh
python -m venv .venv
source .venv/bin/activate              # Windows: .venv\Scripts\activate
pip install -r server/requirements.txt
cd game && npm ci && npm run build && cd ..
uvicorn server.app.main:app --port 8000
```

Open http://localhost:8000 (API documentation at `/api/docs`). For development with hot reload: `cd game && npm run dev` (http://localhost:5173).

### Intel Edge Engine (OpenVINO)

```bash
pip install -r engine/requirements.txt
python -c "import openvino as ov; print(ov.Core().available_devices)"
cd engine
python download_models.py              # face models → OpenVINO IR
python main.py --device best           # best = NPU if present, else GPU, else CPU
```

In the game press **E** → **Connect** → **Use Edge for face**. The panel shows the device in use, latency, inference rate, CPU load and game FPS, and lets you switch CPU / GPU / NPU live. To let the hosted game connect to a local engine, start it with `--allow-origin https://pankh-m6b3.onrender.com`.

Optional:

```bash
python bench.py --record 300           # record a test clip from the webcam
python bench.py                        # benchmark every device and precision → bench/results.csv
python bench.py --scheduler            # fixed 30 Hz vs motion-aware scheduler → bench/scheduler.csv
pip install nncf && python quantize.py # INT8 face-landmark model
python download_models.py --whisper base && python main.py --voice   # offline voice commands
```

### Windows app (PANKH.exe)

```bash
cd game && npm run build && cd ../desktop
npm ci
npm run dist:win                       # → desktop/release/PANKH.exe
```

`PANKH.exe` is portable: it runs the game offline, uses the webcam and the local Edge Engine, and sends leaderboard results to the server named in `pankh-config.json` next to the exe (`{ "api": "https://pankh-m6b3.onrender.com" }`).

## Deploy

The repository includes a Render Blueprint (`render.yaml` + `Dockerfile`): **New → Blueprint → this repository → Apply**. It runs with a built-in SQLite database; for permanent storage, add a `DATABASE_URL` (for example a free Neon PostgreSQL database) in the service's Environment settings. Check `/api/health` → `{"status":"ok","db":"ok"}`.

## Tests

```bash
cd game && npx vitest run                                  # 49 unit tests
npx playwright install chromium && npx playwright test    # 6 end-to-end browser tests
cd .. && python -m pytest server/tests engine/tests       # 15 API and engine tests
```

## Where the AI is

- **Neural, pretrained:** BlazeFace face detection, 478-point face mesh and 52 blendshapes (MediaPipe Face Landmarker), run in the browser or with OpenVINO in the Edge Engine; Whisper speech recognition via OpenVINO GenAI; narration generated offline with Indic Parler-TTS.
- **Statistical / control:** Ability Discovery scoring and assignment, range-of-motion calibration, 1€ filtering, blink timing, dynamic difficulty, motion-aware scheduling, scan timing.

**Privacy:** no camera frame or audio is stored or sent anywhere; the server holds only a nickname and numeric play metrics.
**Not a medical device:** PANKH makes play accessible and movement practice more engaging; its metrics are informational.

## Credits

three.js (MIT) · MediaPipe Tasks Vision and Face Landmarker (Apache-2.0) · OpenVINO™, OpenVINO GenAI, NNCF (Apache-2.0) · Whisper (MIT) · AI4Bharat Indic Parler-TTS (Apache-2.0) · Electron (MIT).
Research basis: ability-based design (Wobbrock et al., 2011), EAR blink detection (Soukupová & Čech, 2016), the 1€ filter (Casiez et al., 2012), dynamic difficulty adjustment (Hunicke, 2005), Camera Mouse (Betke et al., 2002).

Made by Afeefa Izma · Licence: MIT.
