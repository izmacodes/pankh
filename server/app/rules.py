"""What a real flight can look like — used to reject impossible results before they reach a leaderboard."""
from __future__ import annotations

from typing import Optional

# Sky lengths and speeds mirror game/src/core/levels.ts and adapt/dda.ts.
LEVEL_LENGTH = {1: 620, 2: 760, 3: 800, 4: 880}
MAX_SPEED = 14 * 1.5 * 1.6          # fastest difficulty x fastest game speed x boosting all the way
CHUNK = 40                          # the track is generated in 40-unit pieces
MAX_PER_CHUNK = 700                 # every diya at x3, a boosted ring and a freed bird in one piece
SIGNATURE_BONUS = 2500              # the denser signature moment
FINISH_BONUS = 100 + 20 * 4


def max_score(level: int, duration_ms: int, mode: str) -> int:
    reach = duration_ms / 1000 * MAX_SPEED
    if mode != "free":
        reach = min(reach, LEVEL_LENGTH.get(level, 1000))
    return int((reach / CHUNK + 3) * MAX_PER_CHUNK + SIGNATURE_BONUS + FINISH_BONUS)


def min_duration_ms(level: int) -> int:
    return int(LEVEL_LENGTH.get(level, 600) / MAX_SPEED * 1000)


def problem(level: int, mode: str, score: int, stars: int, completed: bool, duration_ms: int) -> Optional[str]:
    """Why a result is impossible, or None when it is plausible."""
    if completed and mode != "free" and duration_ms < min_duration_ms(level):
        return "finished faster than the bird can fly"
    if score > max_score(level, duration_ms, mode):
        return "score is higher than this flight allows"
    if stars > 0 and not completed:
        return "stars need a finished flight"
    return None
