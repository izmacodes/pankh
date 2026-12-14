"""Engine unit tests — pure numpy, no OpenVINO or camera needed."""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scheduler import LatencyStats, MotionAwareScheduler  # noqa: E402
from signals import BLENDSHAPE_NAMES, BLENDSHAPE_SUBSET, BlinkDetector, OneEuro, blendshapes_to_signals, ear, head_pose  # noqa: E402
from speech import levenshtein, match_command  # noqa: E402


def test_ear_known_points():
    open_eye = np.array([[0, 0], [1, 1], [2, 1], [3, 0], [2, -1], [1, -1]], float)
    assert abs(ear(open_eye) - 2 / 3) < 1e-6
    closed = open_eye * np.array([1, 0.05])
    assert ear(closed) < 0.05


def test_blink_short_ignored_long_fires_once():
    def run(closed_ms):
        b, fired, t = BlinkDetector(400), 0, 0.0
        for _ in range(90):
            b.update(0.3, t)
            t += 1 / 30
        start = t + 0.5
        while t < start + 2.0:
            e = 0.05 if start <= t < start + closed_ms / 1000 else 0.3 + 0.001 * np.sin(t)
            fired += b.update(e, t)
            t += 1 / 30
        return fired
    assert run(150) == 0
    assert run(500) == 1


def test_head_pose_frontal_and_roll():
    lm = np.zeros((478, 3))
    lm[33], lm[263] = [100, 100, 0], [200, 100, 0]     # eyes level
    lm[10], lm[152] = [150, 40, 0], [150, 220, 0]      # forehead above chin (image y down)
    p = head_pose(lm)
    assert abs(p["headYaw"]) < 1 and abs(p["headPitch"]) < 1 and abs(p["headRoll"]) < 1
    lm[263] = [200, 130, 0]                            # tilt
    assert abs(head_pose(lm)["headRoll"]) > 10


def test_blendshape_tables():
    assert len(BLENDSHAPE_SUBSET) == 146 and len(set(BLENDSHAPE_SUBSET)) == 146
    assert len(BLENDSHAPE_NAMES) == 52
    s = [0.0] * 52
    s[BLENDSHAPE_NAMES.index("jawOpen")] = 0.8
    s[BLENDSHAPE_NAMES.index("mouthLeft")] = 0.5
    sig = blendshapes_to_signals(s)
    assert sig["jawOpen"] == 0.8 and sig["mouthShift"] == 0.5


def test_one_euro_smooths():
    f, rng = OneEuro(1.0, 0.02), np.random.default_rng(0)
    out = [f(float(x), i / 30) for i, x in enumerate(rng.uniform(-0.5, 0.5, 200))][50:]
    assert np.std(out) < 0.15


def test_scheduler_policy_and_savings():
    s = MotionAwareScheduler()
    for i in range(20):
        s.observe(0.0005, False, 10, i / 30)
    assert s.rate == 10
    s.observe(0.0005, True, 10, 1.0)
    assert s.rate == 30
    for i in range(5):
        s.observe(0.0, False, 150, 2 + i / 30)   # latency guard
    assert s.floor > 10

    def count(adaptive):
        sch, n = MotionAwareScheduler(), 0
        sch.adaptive = adaptive
        for i in range(1800):
            t = i / 30
            sch.observe(0.02 if (t % 10) < 2 else 0.001, False, 12, t)
            n += sch.should_infer(t)
        return n
    assert count(True) < 0.6 * count(False)


def test_latency_stats():
    l = LatencyStats()
    for i in range(1, 101):
        l.push(i)
    assert 94 <= l.p(0.95) <= 96


def test_voice_lexicon():
    assert levenshtein("kitten", "sitting") == 3
    assert match_command("go left please")[0] == "left"
    assert match_command("daayen")[0] == "right"
    assert match_command("udo")[0] == "boost"
    assert match_command("ऊपर")[0] == "up"
    assert match_command("ಬಲಕ್ಕೆ")[0] == "right"
    assert match_command("banana") is None
