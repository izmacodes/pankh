"""
Offline voice commands: microphone → energy VAD → 0.4–3.5 s utterance → Whisper (OpenVINO GenAI)
→ text for the game (plus the flight command it contains, if any). Audio never leaves the device
and is never stored.
"""
from __future__ import annotations

import re
import threading
import time
from pathlib import Path
from typing import Callable, Optional, Tuple

import numpy as np

LEXICON = {
    "left": ["left", "lift", "laft", "lef"],
    "right": ["right", "write", "rite", "ride"],
    "up": ["up", "upper", "upward"],
    "down": ["down", "dawn", "downward"],
    "boost": ["boost", "booster", "boast", "fast", "faster", "fly", "zoom"],
    "pause": ["pause", "stop", "wait"],
    "go": ["go", "start", "resume", "play"],
}
PRIORITY = {"left": 0, "right": 0, "up": 0, "down": 0, "boost": 1, "pause": 2, "go": 3}


def levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def match_command(text: str, min_conf: float = 0.75) -> Optional[Tuple[str, float]]:
    words = "".join(c if c.isalnum() or c.isspace() else " " for c in text.lower()).split()
    best: Optional[Tuple[str, float]] = None
    for w in words:
        for cmd, forms in LEXICON.items():
            for f in forms:
                # Same rule as the game: short words must be exact ("what" is not "wait"), and so must first sounds.
                conf = 1.0 if w == f else 0.0 if min(len(w), len(f)) < 5 or w[0] != f[0] else 1 - levenshtein(w, f) / max(len(w), len(f))
                if best is None or conf > best[1] or (conf == best[1] and PRIORITY[cmd] < PRIORITY[best[0]]):
                    best = (cmd, conf)
    return best if best and best[1] >= min_conf else None


def spoken_text(raw: str) -> str:
    """Whisper's text without its sound notes ("[BLANK_AUDIO]", "(wind blowing)", "*sighs*")."""
    t = re.sub(r"\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|<\|[^|]*\|>", " ", raw)
    return re.sub(r"\s+", " ", t).strip() if re.search(r"\w", t) else ""


class VoiceCommands(threading.Thread):
    def __init__(self, model_dir: Path, device: str, on_command: Callable[[str, str, float, float], None], language: Optional[str] = None):
        super().__init__(daemon=True)
        import openvino_genai as ov_genai  # optional dependency
        self.pipe = ov_genai.WhisperPipeline(str(model_dir), device)
        self.device, self.on_command, self.language = device, on_command, language
        self.running = True
        self.muted = False          # the game is speaking: whatever the microphone hears now is the game itself

    def run(self) -> None:
        import sounddevice as sd
        sr, block = 16000, 480  # 30 ms
        noise, buf, speaking, silence = 0.005, [], False, 0
        with sd.InputStream(samplerate=sr, channels=1, dtype="float32", blocksize=block) as stream:
            while self.running:
                chunk, _ = stream.read(block)
                x = chunk[:, 0]
                if self.muted:
                    speaking, buf, silence = False, [], 0
                    continue
                rms = float(np.sqrt(np.mean(x * x)) + 1e-9)
                if not speaking:
                    noise = 0.98 * noise + 0.02 * rms
                    if rms > max(0.01, noise * 3):
                        speaking, buf, silence = True, [x.copy()], 0
                else:
                    buf.append(x.copy())
                    silence = silence + 1 if rms < noise * 2 else 0
                    dur = len(buf) * block / sr
                    if (silence > 13 and dur > 0.35) or dur > 3.5:   # 400 ms silence, or long enough for any button name
                        speaking = False
                        audio = np.concatenate(buf)
                        t0 = time.perf_counter()
                        kw = {"language": self.language} if self.language else {}
                        try:
                            text = str(self.pipe.generate(audio.tolist(), **kw)).strip()
                        except Exception as e:  # keep listening
                            print("whisper error:", e)
                            continue
                        ms = (time.perf_counter() - t0) * 1000
                        # Every phrase goes to the game, not only flight words: menus match it against their buttons.
                        text = spoken_text(text)
                        if text and not self.muted:
                            m = match_command(text)
                            self.on_command(m[0] if m else "", text, 1.0, ms)
