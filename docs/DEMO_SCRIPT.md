# Demo video (2:30) and judging

| Time | Shot |
|---|---|
| 0:00–0:15 | Hook: "2.68 crore Indians live with a disability. Most games aren't built for them." Title PANKH. |
| 0:15–0:50 | **Ability Discovery** with a live camera: the 14 signal bars react; the Your Controls card appears. Fly hands-free with the face landmarks in the corner preview. |
| 0:50–1:15 | Same level with **one switch** (lanes light up) and **audio-first** (screen dimmed, beacons, captions). Show **Same game, different bodies**. |
| 1:15–1:40 | Adaptation: the assist meter moves; the results-screen chart shows difficulty settling near 70% success; Engine → Fatigue sim → rest suggestion. |
| 1:40–2:10 | Intel: Engine panel on the **NPU** (device, ms, Hz, inferences/min), Task Manager NPU graph, CPU↔GPU↔NPU switch, benchmark chart, **Wi-Fi off** still works. |
| 2:10–2:30 | Impact, architecture, "free, open, offline". Team names. |

Record on the Intel Windows laptop with captions on. Put "measured on …" under any number.

## The 30-second "wow"
1. A judge sits down with hands in lap and does the warm-up. The card says *Steer: head turn · Height: eyebrows · Boost: long blink*.
2. A second judge keeps their head still. PANKH picks *mouth sideways + cheeks*: same game, different bodies.
3. A teammate joins on the keyboard as the charkhi holder (co-op).
4. Turn Wi-Fi off: the game keeps running. Task Manager shows the NPU busy and the CPU mostly free.
5. Engine → Fatigue sim: the game slows gently and suggests a rest.

## Likely questions
- **Isn't this Project Gameface?** Gameface maps faces to mouse and keys for games not designed for it, and the user tunes gestures and thresholds by hand. PANKH finds controllable movements automatically, keeps re-learning range of motion, and is a game designed for multiple bodies, with DDA, audio-first and co-op, running on the Intel NPU with measured results.
- **Why NPU, not GPU?** Vision runs for the whole session. The NPU is built for sustained low-power inference and leaves the GPU free for rendering. Show the measured CPU/GPU load per device.
- **Where is the AI?** Neural: face detection, mesh, blendshapes, Whisper. Algorithmic, on top: discovery scoring, calibration, blink timing, DDA, scheduling. We don't call those "deep learning".
- **Tested with real users?** State exactly who and how many; admit the limits; propose a study with a special school or physiotherapy department.
- **Lighting, glasses, skin tone?** Show `bench/perception.csv`; personal baselines; fallback channels; bring a desk lamp.
- **Medical device?** No. It makes play accessible and practice more engaging; the metrics are informational.
- **Business / scale?** Free core; special schools, rehab centres, CSR; an SDK of the adaptive input layer for other developers.
- **Why a browser?** Zero install; the organisers required a hosted link; the Edge Engine adds local Intel acceleration.

## Before judging
Open the hosted link 2 minutes early (Render cold start). Bring a desk lamp. Start `start_pankh.bat`. Rehearse 5 times.
