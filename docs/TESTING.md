# Testing and validation

## Automated (all passing)
| Suite | Command | Covers |
|---|---|---|
| Vitest (45) | `cd game && npx vitest run` | DDA converges to 0.70 ± 0.08 (skills 0.3/0.6/0.9), lock; calibration maps a ±15° range to full steer and stays in [−1, 1]; 150 ms blink ignored, 500 ms fires once, 2 s hold = pause; EAR; 1€ jitter/lag; scanning (and slow-down after late presses); scheduler 10/30 Hz, onset boost, latency guard, ≥ 40% fewer inferences on a calm session; rest suggestions; voice EN/HI; Intent Bus priority, 250 ms staleness, action latching, co-op roles; **Ability Discovery** on 3 simulated bodies (full 3D with head, full 3D with head still, one-eyebrow scanning, none), role independence, left→left mapping; game sim: bots complete all 3 levels and level 1 in scan mode, cages → flock, deterministic seeds |
| pytest API (7) | `python -m pytest server/tests` | health; profile round-trip; 401/403/404/422; > 200 metric rows rejected; session lifecycle; leaderboard per channel; caregiver report trends; cascade delete; rate limit 429 |
| pytest engine (8) | `python -m pytest engine/tests` | EAR; blink detector (with σ floor); head-pose frame; blendshape tables (146 / 52); 1€; scheduler savings; latency stats; lexicon |
| Playwright (4) | `cd game && npx playwright test` | Real browser plus real API: menu → level 1 by keyboard → pause → gate → results → metrics synced → leaderboard; Discovery screen with a camera stream; "different bodies"; high contrast; one-switch scanning |

The Edge Engine was also exercised end-to-end on CPU: WebSocket stream, foreign-Origin rejection, Private-Network header, device switch (NPU refused where absent), `/bench`, and the scheduler dropping to 10 Hz while still.
