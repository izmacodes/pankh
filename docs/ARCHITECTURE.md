# Architecture

```
Player's Intel Core Ultra Windows laptop (on-device, private)
┌──────────── Browser · PANKH game (Three.js / TS) ─────────────┐   ┌──── PANKH Edge Engine (Python · OpenVINO) ────┐
│ Providers: keyboard · gamepad · switch · voice                  │   │ Webcam → BlazeFace → 478-pt mesh → blendshapes │
│ Perception: MediaPipe (WASM/WebGL)  ◀── or ──  Edge Engine ─────┼◀──│   [NPU, per-model fallback GPU → CPU]          │
│ FaceChannel: ControlMapping → MappingRuntime (1€, ROM, hold)    │ws │ Motion-aware scheduler 10/20/30 Hz + p95 guard │
│ Intent Bus (steer, action, pause, lane; co-op roles)            │   │ Mic → VAD → Whisper (OpenVINO GenAI) [GPU/CPU] │
│ Adapt: DDA · scanning · rest suggestions                        │   │ /status /device /scheduler /calibrate /bench   │
│ Game sim (pure) → Three.js render on Arc iGPU (WebGL)           │   └────────────────────────────────────────────────┘
│ Audio: procedural SFX, HRTF beacons, narration, captions        │
└────────────────────────────┬────────────────────────────────────┘
                             │ HTTPS JSON (nickname + numeric metrics only; offline queue)
                    Cloud: Render (FastAPI serves /api + built game) ── Neon PostgreSQL
```

## Design decisions
- **One signal vocabulary.** Both perception paths emit the same 14 named signals (`adapt/signals.ts`, `engine/signals.py`). Discovery, calibration and mapping therefore run in the browser and behave the same whichever path runs inference. The Edge Engine runs the *same* MediaPipe networks through OpenVINO, so results match the browser path.
- **Pure game simulation.** `core/game.ts` has no rendering. Bots drive it in unit tests (all three levels, scan mode, determinism).
- **Intent Bus.** The newest, most confident steer wins. One-frame actions are latched until the game reads them, so a 30 Hz provider never loses an event to a 60 Hz loop. In co-op, P1 owns X and P2 owns Y and boost.
- **Speech.** Edge Engine Whisper → Vosk in the page (offline) → the browser's speech service. All three feed one matcher, which presses a button only when one name clearly fits.
- **Degradation ladder.** Edge Engine → browser MediaPipe → keyboard/switch. Three signals → full 3D, two → lanes with automatic height, one → scanning.

## Request lifecycle (one head-control frame, Edge path)
1. The engine grabs a frame (OpenCV, 640×480 @ 30 FPS). The scheduler decides whether this frame gets inference.
2. Tracking ROI (or BlazeFace when tracking is lost) → rotated 256×256 crop → landmarks → blendshapes, on the NPU.
3. Head pose from the 3D landmarks, plus signals. Velocity and action onsets update the scheduler.
4. `{"type":"frame","signals":{…},"lat_ms":…,"e2e_ms":…,"dev":"NPU","rate_hz":20}` goes over the WebSocket.
5. The browser `FaceChannel` maps the frame with the player's `ControlMapping` and publishes an intent. The game applies it on the next frame.
6. Every second the game logs a metric row. When the flight ends, the whole flight is saved on the device and then sent with `POST /api/sessions/sync`, at once or the next time the player is online.

## Security and privacy
- API: Pydantic validation; random bearer token per player (`<id>.<secret>`) of which only an HMAC-SHA256 is stored; owner checks (403); sliding-window rate limit (429); restricted CORS; security headers; generic 500s.
- Engine: binds to 127.0.0.1 only; WebSocket Origin check: any port on this computer, plus the hosted game (foreign origins get close code 4403); Private-Network-Access header only for allowed origins.
- No raw images or audio are stored anywhere. Secrets live in `.env` or the Render dashboard.

## Performance budget (60 FPS = 16.7 ms)
Render ≤ 10 ms on the GPU · game logic ≤ 2 ms · intent handling ≤ 1 ms. Vision runs asynchronously at 10–30 Hz. The bird's position smoothing covers the gaps between inferences.
