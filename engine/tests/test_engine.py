"""Engine unit tests — pure numpy, no OpenVINO or camera needed."""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scheduler import LatencyStats, MotionAwareScheduler  # noqa: E402
from signals import BLENDSHAPE_NAMES, BLENDSHAPE_SUBSET, BlinkDetector, OneEuro, blendshapes_to_signals, ear, head_pose  # noqa: E402
from speech import levenshtein, match_command, spoken_text  # noqa: E402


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
    assert match_command("turn right")[0] == "right"
    assert match_command("boost")[0] == "boost"
    assert match_command("banana") is None


def test_voice_near_words_are_not_commands():
    for w in ("what", "light", "lets", "paws", "app"):
        assert match_command(w) is None, w


def test_spoken_text_drops_whisper_sound_notes():
    assert spoken_text(" [BLANK_AUDIO]") == "" and spoken_text("(wind blowing)") == "" and spoken_text(" . ") == ""
    assert spoken_text(" My progress.") == "My progress."


def test_device_order_prefers_npu_then_gpu_then_cpu():
    pytest.importorskip("openvino")
    from vision import device_order, fallback_note
    assert device_order("NPU", ["CPU", "GPU.0", "NPU"]) == ["NPU", "GPU", "CPU"]
    assert device_order("NPU", ["CPU", "GPU"]) == ["GPU", "CPU"]          # UHD / Iris Xe laptop: no NPU
    assert device_order("GPU", ["CPU", "GPU", "NPU"]) == ["GPU", "NPU", "CPU"]
    assert device_order("CPU", ["CPU"]) == ["CPU"]
    note = fallback_note("face_detector", "GPU", "CPU", RuntimeError("clBuildProgram failed"))
    assert "using CPU" in note and "graphics driver" in note


def test_model_falls_back_per_device_with_a_note(monkeypatch):
    pytest.importorskip("openvino")
    import vision

    class Core:
        def compile_model(self, _m, d, _cfg):
            if d == "GPU":
                raise RuntimeError("driver too old")
            return f"compiled on {d}"
    p = vision.VisionPipeline.__new__(vision.VisionPipeline)
    p.core, p.available, p.precision, p.notes = Core(), ["CPU", "GPU"], "FP16", []
    monkeypatch.setattr(p, "_read", lambda _k: None)
    assert p._compile_one("det", "NPU") == ("compiled on CPU", "CPU")
    assert len(p.notes) == 1 and "Update the Intel graphics driver" in p.notes[0]


def test_any_local_port_may_connect_and_foreign_sites_may_not():
    pytest.importorskip("cv2")
    pytest.importorskip("openvino")
    from main import DEFAULT_ORIGINS, origin_allowed
    for ok in ("http://127.0.0.1:5180", "http://localhost:8001", "http://127.0.0.1:61234", "https://pankh-m6b3.onrender.com"):
        assert origin_allowed(ok, DEFAULT_ORIGINS), ok
    for bad in ("", "null", "http://evil.com", "http://localhost.evil.com:8000", "http://127.0.0.1:8000.evil.com", "https://pankh-m6b3.onrender.com.evil.com", "http://localhost:80\n"):
        assert not origin_allowed(bad, DEFAULT_ORIGINS), bad


def test_head_yaw_has_the_same_sign_as_the_browser():
    """Nose toward the image's left side (the player's right) is negative on both paths, so one saved mapping fits both."""
    import signals
    n = max(signals.YAW_POINTS) + 1 if hasattr(signals, "YAW_POINTS") else 478
    base = np.zeros((n, 3))
    base[33], base[263], base[10], base[152], base[1] = [-30, 0, 0], [30, 0, 0], [0, -50, 0], [0, 50, 0], [0, 0, -20]
    def turn(deg):
        a = np.radians(deg)
        return base @ np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]).T
    for deg in (-20, 20):
        p = turn(deg)
        yaw = head_pose(p)["headYaw"]
        assert abs(abs(yaw) - 20) < 2
        assert np.sign(yaw) == np.sign(p[1][0])      # nose on the left of the picture: negative


def test_game_can_mute_the_microphone_and_ask_for_a_steady_camera():
    import main
    e = main.Engine.__new__(main.Engine)
    class Box:
        muted, min_hz = False, 5
    e.voice, e.sched, e.muted = Box(), Box(), False
    e.control({"type": "mute", "on": True})
    assert e.muted and e.voice.muted
    e.control({"type": "mute", "on": False})
    assert not e.voice.muted
    e.control({"type": "min_hz", "hz": 500})
    assert e.sched.min_hz == 30
