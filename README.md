# PANKH — every person can fly

**PANKH is an AI-powered 3D flight game that works out what each player can move and builds the controls around them.**
Game for Good 2026 · CMRIT × Intel · Track 1 · PS02 *AccessQuest: Gaming Without Barriers*.

You guide a paper-kite bird through Indian skies, collecting diyas, freeing caged birds and flying through the lantern gate. No player has to fit a controller. A short **Ability Discovery** warm-up (under a minute, or a relaxed pace with more time per move) measures which face movements each player controls reliably and maps them to steering and boost. Any movement works: a head turn, eyebrows, eyes left and right, mouth, a long blink, or a single eyebrow. One switch, voice, keyboard/gamepad and audio-first play work too.

Face perception runs **on the device**. In the browser it uses MediaPipe; on an Intel PC the **PANKH Edge Engine** runs the same networks with **OpenVINO™** on the CPU, integrated GPU or Core™ Ultra NPU.

| | |
|---|---|
| Play online | https://pankh-m6b3.onrender.com/ |
| Windows app | `PANKH.exe` (portable, no install) — run `setup.bat`, then `run.bat` |
| Source | https://github.com/izmacodes/pankh |

---

## Supported platform and requirements

PANKH is made for **Intel-powered Windows PCs**.

| | |
|---|---|
| System | Windows 10 or 11, 64-bit |
| Processor | Intel Core Ultra or later recommended (NPU). The game also runs on other 64-bit Intel Core processors, using the CPU or integrated graphics |
| Graphics | WebGL 2; Intel Arc, Iris Xe or UHD |
| Camera, microphone | Webcam for face controls, microphone for voice control. Both are optional |
| To build | Node.js 20.19 or newer, 64-bit Python 3.10 to 3.12, Git, internet for the first setup |

What has and has not been checked on real hardware is listed in [docs/TESTING.md](docs/TESTING.md).

## Quick start on Windows

1. Install [Node.js](https://nodejs.org) 20.19 or newer and [Python 3.11](https://www.python.org/downloads/) (64-bit).
2. Double-click `setup.bat` once, with internet.
3. Double-click `run.bat` to play. From then on the game works offline.

`run.bat engine` also starts the Intel Edge Engine. `run.bat web` plays in the browser at http://localhost:8001. Help is in `READ-ME-FIRST.txt`.

## How to play

1. Open the game in Chrome or Edge (or run `PANKH.exe`) and allow the camera. Video never leaves the device.
2. Press **Discover my controls**, sit back with your hands in your lap. The bird explains what will happen, then asks for one small move at a time. You can skip the introduction.
3. A **Your Controls** card appears, for example *Steer: Head turn · Height: Eyebrows · Boost: Long blink*. It reads your controls out, every row has a live meter, and you get ten seconds to try them. Press **Fly!**

The home screen has four sections: **Play**, **My Controls**, **My Progress** and **Settings & Intel**.

Other ways to play (**My Controls → Choose how to play**): head + long blink · eyes only · voice · one switch · keyboard/gamepad · audio-first.
In **Challenge** (**Play**), up to four people on one device take turns on the same sky, each with their own controls. Players who already flew come along as named ghost birds, and a bar shows who is in front. At the end everyone sees a comparison of score, time, accuracy and reaction time.
In **Kite & Charkhi co-op** (**Play**), one player steers the kite and the other holds the charkhi (height and boost), each with their own input.

Keys: arrows/WASD steer, Space boosts, P pauses, **V** turns voice control on or off, **X** skips what the bird is saying, **E** opens the Intel Engine panel, **Shift+C** toggles captions.
Every input can pause: hold a switch for 1.5 s, say "pause", or hold your action signal (2 s for a blink, 3 s for a face movement). If the camera loses your face for more than a second, the game pauses itself.

## Features

- **4 skies, each with a goal and a special moment:** Dawn Fields (practice, no fail), Festival City, Sankranti Skies (kite festival) and Monsoon Storm (finale), with diyas, wind rings, caged birds that join your flock, storm clouds, kite strings, gusts, lightning (photosensitivity-safe by default) and a lantern gate.
- **Ability Discovery:** a short spoken and written introduction, 8 moves with a rest before each, live "I saw that!" feedback, 14 face signals scored by controllability (Fisher ratio), repeatability, onset speed and independence; automatic fallback from full 3D to 2D lanes to one-signal scanning.
- **Every input works in every menu:** mouse, keyboard, gamepad, one switch, head, eyes and voice. Nothing moves until you choose a hands-free mode, and a status bar shows what is on.
- **Offline voice control:** say a button's name, "show numbers" and then a number, "next", "back", "menu", "skip", "voice off" and "voice on", or "left / right / boost / pause" while flying. It uses Whisper in the Edge Engine, a built-in offline Indian English model, or the browser's speech service. The microphone is closed while the game talks, so it never answers itself, and a half-heard name is checked with you before anything is pressed. Push to talk and a wake word ("Pankh") are in Settings.
- **Test and fine-tune:** a practice card shows each control working, and sensitivity, dead zone and hold time can be adjusted.
- **Kind coaching:** the game tells you when a movement isn't working ("I didn't see that one — try a slightly bigger move", "Bring your head back to the middle to fly straight", "To boost, hold your move a little longer", "Sorry, I didn't catch that…").
- **Privacy preview:** the camera image is never shown — only a glowing dot outline of your face.
- **Personal calibration:** range-of-motion learning, 1€ filtering and deliberate long-blink detection that ignores natural blinks.
- **Adaptive difficulty:** keeps each player near 70% success, shown as an Assist meter, with a chart of how the game adapted on the results screen.
- **Accessible by design:** one-switch scanning for lanes and menus, 3D sound beacons and narration for audio-first play, captions for every sound, high contrast, colour-blind palette, text size, reduced motion, game speed 50–150%, aim assist.
- **Recorded narration:** every spoken line is pre-recorded with an Indian English voice (AI4Bharat Indic Parler-TTS) and quality-checked by transcribing it back with Whisper. Sentences play in a queue, so none are cut off, and the music dips under the voice.
- **Reasons to fly again:** streaks, close-call bonuses, three power-ups, a ghost of your best flight, a daily challenge and bird colours to unlock.
- **Encouragement:** friendly cheers, a sticker book of 16 effort-based stickers, a festival postcard after each sky, and a customisable bird.
- **Fair leaderboards:** players are ranked only against others using the same input; your own rank is always shown, for today, this week or all time. Impossible scores are refused.
- **Caregiver report:** flights appear at once, even offline, and sync later. Open it by share code, or export PDF or CSV.
- **Intel Edge Engine:** OpenVINO inference on CPU / GPU / NPU with per-model fallback, live device switching, an on-device benchmark, a motion-aware scheduler (10/20/30 Hz) and optional offline Whisper voice commands.
- **Smooth on modest laptops:** graphics quality starts lighter on Intel UHD/HD graphics and adapts to the frame rate.

## Project structure

```
game/      Vite + TypeScript + Three.js game
  src/adapt/   Ability Discovery, calibration, 1€ filter, blink detection, DDA, scanning, scheduler
  src/input/   Intent Bus + providers: keyboard, gamepad, switch, voice, MediaPipe, Edge Engine
  src/core/    levels, game simulation, 3D world and models
  src/audio/   sound effects, ambient drone, spatial beacons, narrator
  src/data/    players, flight history and report export (saved on the device)
  src/ui/      screens, HUD, Engine panel, settings
  public/voice/  recorded narration clips + quality report
server/    FastAPI + SQLAlchemy API (PostgreSQL or SQLite); also serves the built game
engine/    PANKH Edge Engine: Python + OpenVINO, benchmark, INT8 quantisation, Whisper voice
desktop/   Windows desktop app (Electron) → PANKH.exe
tools/voicepack/  narration generator (Indic Parler-TTS + Whisper check)
docs/      overview, requirements, architecture, API specification, testing
```

## Run step by step

`setup.bat` does all of this for you. To do it by hand, in Command Prompt:

```bat
git clone https://github.com/izmacodes/pankh.git
cd pankh
py -3.11 -m venv .venv
.venv\Scripts\activate
pip install -r server\requirements.txt
cd game
npm ci
npm run build
cd ..
uvicorn server.app.main:app --port 8001
```

Open http://localhost:8001 (API documentation at `/api/docs`). Any free port works. For development with hot reload, run the server on port 8000 (or set `PANKH_API` to its address), then `cd game && npm run dev` (http://localhost:5173).

### Intel Edge Engine (OpenVINO)

```bat
pip install -r engine\requirements.txt
python -c "import openvino as ov; print(ov.Core().available_devices)"
cd engine
REM Face models to OpenVINO IR
python download_models.py
REM Each model uses the NPU, else the GPU, else the CPU
python main.py --device best
```

In the game press **E** → **Connect** → **Use Edge for face**. The panel shows the device in use, latency, inference rate, CPU load and game FPS, and lets you switch CPU / GPU / NPU live. The engine accepts the game from any port on this computer. The hosted game is allowed too; for another address add `--allow-origin https://your-address`.

Optional:

```bat
REM Record a test clip from the webcam
python bench.py --record 300
REM Benchmark every device and precision to bench/results.csv
python bench.py
REM Fixed 30 Hz vs motion-aware scheduler to bench/scheduler.csv
python bench.py --scheduler
REM INT8 face-landmark model
pip install nncf && python quantize.py
REM Offline voice commands
python download_models.py --whisper base && python main.py --voice
```

### Windows app (PANKH.exe)

```bat
cd game && npm run build && cd ..\desktop
npm ci
REM Creates desktop\release\PANKH.exe
npm run dist:win
```

**Sharing it:** copy `PANKH.exe` alone to another 64-bit Windows PC. The game, its sounds, the face and voice models and the runtime are packed inside, so Node.js and Python are not needed there. It is not code-signed, so Windows may warn: choose **More info → Run anyway**. The Intel Edge Engine is separate: on that PC, use the source folder with `setup.bat` and `run.bat engine`. `PANKH.exe` is not stored in Git because of its size.

`PANKH.exe` runs the game offline and uses the webcam and the local Edge Engine. Settings are optional, in a `pankh-config.json` next to the exe:

```json
{ "api": "https://pankh-m6b3.onrender.com", "port": 5180, "engine": "http://127.0.0.1:8765" }
```

`api` is the leaderboard server, `port` is the game's local port (the next free one is used if it is busy), and `engine` is the Edge Engine address.

## Deploy

The repository includes a Render Blueprint (`render.yaml` + `Dockerfile`): **New → Blueprint → this repository → Apply**. It runs with a built-in SQLite database; for permanent storage, add a `DATABASE_URL` (for example a free Neon PostgreSQL database) in the service's Environment settings. Check `/api/health` → `{"status":"ok","db":"ok"}`.

## Tests

```bat
REM 159 unit tests
cd game && npx vitest run
REM 45 end-to-end browser tests
npx playwright install chromium && npx playwright test
REM 27 API and engine tests
cd .. && pip install pytest httpx && python -m pytest server/tests engine/tests
```

## Where the AI is

- **Neural, pretrained:** BlazeFace face detection, 478-point face mesh and 52 blendshapes (MediaPipe Face Landmarker), run in the browser or with OpenVINO in the Edge Engine; Whisper speech recognition via OpenVINO GenAI; narration generated offline with Indic Parler-TTS.
- **Statistical / control:** Ability Discovery scoring and assignment, range-of-motion calibration, 1€ filtering, blink timing, dynamic difficulty, motion-aware scheduling, scan timing.

**Privacy:** PANKH never stores or sends camera frames or audio, and the server holds only a nickname, control settings and numeric play metrics. One exception: in a browser, if neither the Edge Engine nor the built-in voice model can run, voice control uses the browser's own speech service, which may send audio to the browser's maker. MediaPipe's usage statistics are removed from the build.
**Not a medical device:** PANKH makes play accessible and movement practice more engaging; its metrics are informational.

## Credits

three.js (MIT) · MediaPipe Tasks Vision and Face Landmarker (Apache-2.0) · OpenVINO™, OpenVINO GenAI, NNCF (Apache-2.0) · Vosk and its Indian English model (Apache-2.0) · Nunito (OFL) · Whisper (MIT) · AI4Bharat Indic Parler-TTS (Apache-2.0) · Electron (MIT).
Research basis: ability-based design (Wobbrock et al., 2011), EAR blink detection (Soukupová & Čech, 2016), the 1€ filter (Casiez et al., 2012), dynamic difficulty adjustment (Hunicke, 2005), Camera Mouse (Betke et al., 2002).

Made by Afeefa Izma · Licence: MIT.
