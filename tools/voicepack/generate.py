"""
PANKH voice pack generator — AI4Bharat Indic Parler-TTS (Apache-2.0), Indian speakers for
English, Hindi and Kannada. Every clip is checked by transcribing it back with Whisper; clips that
don't match the intended sentence are regenerated (up to 4 tries).

  python tools/voicepack/generate.py            # generate missing clips
  python tools/voicepack/generate.py --redo     # regenerate everything
Output: game/public/voice/<lang>/<key>.mp3 + manifest.json + qa_report.csv
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import time
import unicodedata
from pathlib import Path

import lameenc
import numpy as np
import torch

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "game" / "public" / "voice"
LINES = Path(__file__).with_name("lines.json")
MODEL = "ai4bharat/indic-parler-tts"
SPEAKER = {"en": "Mary", "hi": "Divya", "kn": "Anu"}   # recommended Indian speakers per language
WHISPER_LANG = {"en": "english", "hi": "hindi", "kn": "kannada"}
MAX_CER = {"en": 0.22, "hi": 0.30, "kn": 0.42}        # Whisper is weaker on Kannada


def describe(lang: str) -> str:
    return (f"{SPEAKER[lang]}'s voice is clear, warm and friendly, speaking at a moderate pace with a gentle, "
            "encouraging tone and very clear pronunciation. The recording is of very high quality, with the "
            "speaker's voice sounding clear and very close up, with no background noise.")


def norm(t: str) -> str:
    t = unicodedata.normalize("NFC", t.lower())
    t = re.sub(r"[‌‍]", "", t)
    t = re.sub(r"[^\w\s]", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def cer(ref: str, hyp: str) -> float:
    a, b = norm(ref).replace(" ", ""), norm(hyp).replace(" ", "")
    if not a:
        return 0.0
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1] / len(a)


def polish(x: np.ndarray, sr: int) -> np.ndarray:
    """Trim silence, normalise loudness, gentle fades."""
    x = x.astype(np.float32)
    env = np.convolve(np.abs(x), np.ones(int(sr * 0.02)) / int(sr * 0.02), mode="same")
    idx = np.where(env > 0.02 * env.max())[0]
    if len(idx):
        pad = int(sr * 0.08)
        x = x[max(0, idx[0] - pad): min(len(x), idx[-1] + pad)]
    rms = np.sqrt(np.mean(x ** 2)) + 1e-9
    x = x * (0.12 / rms)
    x = np.tanh(x * 1.2) / np.tanh(1.2) * 0.95          # soft limiter
    f = min(len(x) // 4, int(sr * 0.012))
    if f > 0:
        x[:f] *= np.linspace(0, 1, f)
        x[-f:] *= np.linspace(1, 0, f)
    return x


def to_mp3(x: np.ndarray, sr: int) -> bytes:
    enc = lameenc.Encoder()
    enc.set_bit_rate(64)
    enc.set_in_sample_rate(sr)
    enc.set_channels(1)
    enc.set_quality(2)
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes()
    return enc.encode(pcm) + enc.flush()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--redo", action="store_true")
    ap.add_argument("--langs", default="en,hi,kn")
    ap.add_argument("--no-qa", action="store_true")
    ap.add_argument("--limit", type=int, default=0, help="only the first N lines per language (trial run)")
    a = ap.parse_args()
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer, pipeline

    dev = "mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu"
    print("device:", dev)
    model = ParlerTTSForConditionalGeneration.from_pretrained(MODEL).to(dev)
    tok = AutoTokenizer.from_pretrained(MODEL)
    dtok = AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path)
    sr = model.config.sampling_rate
    asr = None if a.no_qa else pipeline("automatic-speech-recognition", model="openai/whisper-small", device="cpu")

    lines = [l for l in json.loads(LINES.read_text()) if l["lang"] in a.langs.split(",")]
    if a.limit:
        lines = [l for lang in a.langs.split(",") for l in [x for x in lines if x["lang"] == lang][: a.limit]]
    report_path = OUT / "qa_report.csv"
    report = {}
    if report_path.exists() and not a.redo:
        for r in csv.DictReader(report_path.open(encoding="utf-8")):
            report[(r["lang"], r["key"])] = r
    t0 = time.time()
    for i, l in enumerate(lines):
        path = OUT / l["lang"] / f"{l['key']}.mp3"
        if path.exists() and not a.redo:
            continue
        path.parent.mkdir(parents=True, exist_ok=True)
        desc = dtok(describe(l["lang"]), return_tensors="pt").to(dev)
        prompt = tok(l["text"], return_tensors="pt").to(dev)
        best = None
        for attempt in range(4):
            torch.manual_seed(1000 + attempt)
            with torch.no_grad():
                g = model.generate(input_ids=desc.input_ids, attention_mask=desc.attention_mask,
                                   prompt_input_ids=prompt.input_ids, prompt_attention_mask=prompt.attention_mask)
            x = polish(g.cpu().numpy().squeeze(), sr)
            dur = len(x) / sr
            heard, err = "", 0.0
            if asr is not None:
                heard = asr({"raw": x, "sampling_rate": sr}, generate_kwargs={"language": WHISPER_LANG[l["lang"]], "task": "transcribe"})["text"]
                err = cer(l["text"], heard)
            # Too short or too long for the sentence also counts as a failure (cut-off or babbling).
            n = len(norm(l["text"]))
            bad_len = dur < 0.25 + n * 0.035 or dur > 1.5 + n * 0.16
            score = err + (1.0 if bad_len else 0.0)
            if best is None or score < best[0]:
                best = (score, x, heard, err, dur, attempt)
            if err <= MAX_CER[l["lang"]] and not bad_len:
                break
        _, x, heard, err, dur, attempt = best
        path.write_bytes(to_mp3(x, sr))
        report[(l["lang"], l["key"])] = {"lang": l["lang"], "key": l["key"], "text": l["text"], "heard": heard.strip(),
                                         "cer": f"{err:.3f}", "seconds": f"{dur:.2f}", "tries": attempt + 1,
                                         "ok": "yes" if err <= MAX_CER[l["lang"]] else "CHECK"}
        el = time.time() - t0
        print(f"[{i + 1}/{len(lines)}] {l['lang']} cer={err:.2f} {dur:.1f}s tries={attempt + 1}  ({el / 60:.1f} min)  {l['text'][:60]}", flush=True)
        if (i + 1) % 10 == 0:
            write(report, report_path)
    write(report, report_path)


def write(report: dict, report_path: Path) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    rows = sorted(report.values(), key=lambda r: (r["lang"], r["key"]))
    with report_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["lang", "key", "text", "heard", "cer", "seconds", "tries", "ok"])
        w.writeheader()
        w.writerows(rows)
    manifest = {}
    for lang_dir in sorted(p for p in OUT.iterdir() if p.is_dir()):
        manifest[lang_dir.name] = sorted(p.stem for p in lang_dir.glob("*.mp3"))
    (OUT / "manifest.json").write_text(json.dumps(manifest))


if __name__ == "__main__":
    main()
