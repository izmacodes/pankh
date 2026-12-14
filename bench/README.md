# bench/ — measured numbers only

Nothing in this folder is typed by hand. Every file is produced by a script on the Intel AI PC used for the demo
and records the machine, OpenVINO version and device names.

| File | Produced by | What it shows |
|---|---|---|
| `clip.mp4` | `python engine/bench.py --record 300` | Fixed 10 s webcam clip (no live variance) |
| `results.csv`, `chart.png` | `python engine/bench.py --frames 300` or the in-game **Engine → Run benchmark** | p50/p95 latency, FPS, CPU % per device (CPU/GPU/NPU) and precision (FP16/FP32/INT8) |
| `scheduler.csv` | `python engine/bench.py --scheduler` | Fixed 30 Hz vs motion-aware scheduler: inferences/min, CPU %, p95 staleness |
| `user_testing.csv` | filled in by hand during tester sessions | tester, mapping chosen, level-1 time, rating |
| `perception.csv` | filled in by hand from recorded clips | blink detection / false positives per condition |

Write "measured on [laptop model, OpenVINO version, driver]" under every chart you show.
