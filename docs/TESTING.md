# Testing and validation

## Automated (all passing on 14 Dec 2026 — re-run on the Intel laptop)
| Suite | Command | Covers |
|---|---|---|
| Vitest (42) | `cd game && npx vitest run` | DDA converges to 0.70 ± 0.08 (skills 0.3/0.6/0.9), lock; calibration maps a ±15° range to full steer and stays in [−1, 1]; 150 ms blink ignored, 500 ms fires once, 2 s hold = pause; EAR; 1€ jitter/lag; scanning (and slow-down after late presses); scheduler 10/30 Hz, onset boost, latency guard, ≥ 40% fewer inferences on a calm session; rest suggestions; voice EN/HI; Intent Bus priority, 250 ms staleness, action latching, co-op roles; **Ability Discovery** on 3 simulated bodies (full 3D with head, full 3D with head still, one-eyebrow scanning, none), role independence, left→left mapping; game sim: bots complete all 3 levels and level 1 in scan mode, cages → flock, deterministic seeds |
| pytest API (7) | `python -m pytest server/tests` | health; profile round-trip; 401/403/404/422; > 200 metric rows rejected; session lifecycle; leaderboard per channel; carer report trends; cascade delete; rate limit 429 |
| pytest engine (8) | `python -m pytest engine/tests` | EAR; blink detector (with σ floor); head-pose frame; blendshape tables (146 / 52); 1€; scheduler savings; latency stats; lexicon |
| Playwright (3) | `cd game && npx playwright test` | Real browser plus real API: menu → level 1 by keyboard → pause → gate → results → metrics synced → leaderboard; Discovery screen with a camera stream; "different bodies"; high contrast; one-switch scanning |

The Edge Engine was also exercised end-to-end on CPU: WebSocket stream, foreign-Origin rejection, Private-Network header, device switch (NPU refused where absent), `/bench`, and the scheduler dropping to 10 Hz while still.

## To do on the Intel laptop (results go in `bench/`)
1. **Benchmark:** `python engine/bench.py --record 300` then `python engine/bench.py` → CPU vs GPU vs NPU (FP16/FP32/INT8).
2. **Scheduler:** `python engine/bench.py --scheduler` → inferences/min and CPU %, fixed vs adaptive. Also show the Task Manager NPU graph.
3. **Perception:** 5 people × (glasses / no glasses) × (bright / dim) × 2 min natural behaviour + 20 deliberate blinks → `bench/perception.csv`. Report where accuracy drops (skin tone, beards, low light).
4. **Usability:** at least 5 testers, including hands-in-lap, head-still, and if possible one intended user with consent → `bench/user_testing.csv` (mapping chosen, discovery seconds, level-1 time, rating 1–5, a quote).
5. **Baseline:** fixed-sensitivity head control (Settings → lock difficulty, manual "Head + blink") vs Ability Discovery, with the same testers → level-1 time and misses.
6. **Accessibility:** keyboard-only menus, Windows Narrator on menus, contrast check, reduced motion, an eyes-closed audio-first run of level 1.
7. **Offline:** Wi-Fi off → the game (localhost build) and the Edge Engine keep working; the queue syncs when back online.

Report only measured results.
