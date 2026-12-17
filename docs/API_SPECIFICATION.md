# API specification

Base path `/api`. Interactive docs are at `/api/docs`. Errors: 401 missing or invalid token · 403 not owner · 404 not found · 422 validation · 429 rate-limited · 500 generic.

| Method · path | Auth | Body → response |
|---|---|---|
| `GET /health` | — | → `{status:"ok", db:"ok"}` |
| `POST /players` | — | `{handle}` (1–24 chars, `[\w\- .]`) → `201 {id, token, share_code}` |
| `GET /players/{id}/profile` | Bearer (owner) | → `{channel, calibration, a11y, updated_at}` |
| `PUT /players/{id}/profile` | Bearer (owner) | `{channel, calibration (ControlMapping JSON), a11y}` → profile |
| `PUT /players/{id}/handle` | Bearer (owner) | `{handle}` → `204` |
| `POST /sessions/sync` | Bearer | One finished flight: `{client_id, level, mode, channel, engine, started_at, duration_ms, score, stars, completed, avg_latency_ms, rest_prompts, metrics[≤ 400]}` → session. Sending the same `client_id` again returns the stored flight. `422` if the result is impossible, `429` after 60 flights in 10 minutes |
| `POST /sessions` | Bearer | `{level 1–10, mode journey/free/challenge, channel, engine}` → `201 {id}` |
| `POST /sessions/{id}/metrics` | Bearer (owner) | `[{t_ms, rom_yaw, rom_pitch, reaction_ms, blink_rate, difficulty 0–1, fatigue}]` (≤ 200 rows) → `204` |
| `PATCH /sessions/{id}` | Bearer (owner) | `{score ≥ 0, stars 0–3, completed, avg_latency_ms}` → session |
| `GET /leaderboard/board?level=&channel=&period=&tz=` | optional Bearer | → `{rows: top 10 [{rank, handle, score, stars, me}], you, total}`. `period` is today, week or all; `tz` is minutes from UTC |
| `GET /leaderboard?level=&channel=&period=&tz=` | — | → top 20 `[{handle, score, stars, channel}]` (best completed run per player, within one channel) |
| `GET /reports/{share_code}` | share code | → `{handle, sessions[], trends:{rom_yaw[], rom_pitch[], reaction_ms[]}}` |

`channel` ∈ head, eyes, voice, switch, keys, audio, face (discovered mapping), coop.

## Tables
- `players(id uuid pk, handle varchar24, token_hash char64, share_code char8 unique, created_at)`
- `profiles(player_id pk fk→players cascade, channel check, calibration json/jsonb, a11y json/jsonb, updated_at)`
- `sessions(id uuid pk, player_id fk cascade, level 1..10, mode, channel check, engine, started_at, ended_at, score ≥ 0, stars 0..3, completed, avg_latency_ms, client_id, duration_ms, rest_prompts, ranked)`; `(player_id, client_id)` unique; indexes `(player_id, started_at desc)` and `(level, channel, score desc)`
- `session_metrics(id bigserial, session_id fk cascade, t_ms, rom_yaw, rom_pitch, reaction_ms, blink_rate, difficulty 0..1, fatigue)`; index `(session_id, t_ms)`

# Edge Engine local API (`http://127.0.0.1:8765`)

| Endpoint | Purpose |
|---|---|
| `WS /intents` | Streams `status` on connect, then `frame` messages `{t, face, signals{14}, landmarks[], steer[x,y], action, lat_ms, e2e_ms, dev, rate_hz, per_min, fps, cpu}` and a `voice` message `{cmd, text, conf, ms}` for every phrase heard (`cmd` is empty when it is not a flight command) |
| `GET /status` | devices (from `Core().available_devices`), active device per model, precision, FPS, latency p50/p95, e2e p95, rate, per-minute count, CPU %, voice status, OpenVINO version, `notes` (why a chip was not used) |
| `POST /device {"device":"NPU|GPU|CPU|AUTO"}` | Hot-switch the inference device (recompiles; 400 if not present) |
| `POST /scheduler {"mode":"adaptive|fixed"}` | Motion-aware vs fixed 30 Hz |
| `POST /calibrate` | Reset blink baseline and filters |
| `GET /bench?frames=300` | Times every device × precision on the same frames → rows + `bench/results.csv` |
