"""
PANKH voice pack generator — AI4Bharat Indic Parler-TTS (Apache-2.0), Indian speakers for
English. Every clip is checked by transcribing it back with Whisper; clips that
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
SPEAKER = {"en": "Mary"}   # Indian English speaker
WHISPER_LANG = {"en": "english"}
MAX_CER = {"en": 0.22}


def describe(lang: str) -> str:
    return (f"{SPEAKER[lang]}'s voice is clear, warm and friendly, speaking at a moderate pace with a gentle, "
            "encouraging tone and very clear pronunciation. The recording is of very high quality, with the "
            "speaker's voice sounding clear and very close up, with no background noise.")


def norm(t: str) -> str:
    t = unicodedata.normalize("NFC", t.lower())
    t = re.sub(r"[‌‍]", "", t)
    t = re.sub(r"[^\w\s]", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def cer(ref: str, hyp: str, lang: str = "en") -> float:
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


def longest_gap(x: np.ndarray, sr: int) -> float:
    """Longest silent stretch inside the speech (seconds) — catches mid-sentence breaks and pauses."""
    hop = int(sr * 0.02)
    frames = np.sqrt(np.convolve(x ** 2, np.ones(hop) / hop, mode="same")[::hop])
    voiced = frames > 0.08 * frames.max()
    idx = np.where(voiced)[0]
    if len(idx) < 2:
        return 99.0
    run = best = 0
    for v in voiced[idx[0]: idx[-1] + 1]:
        run = 0 if v else run + 1
        best = max(best, run)
    return best * 0.02


def clipped(x: np.ndarray) -> float:
    return float(np.mean(np.abs(x) > 0.94))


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
    ap.add_argument("--redo", action="store_true", help="regenerate every clip")
    ap.add_argument("--langs", default="en")
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--rounds", type=int, default=3, help="retry rounds for clips that fail the checks")
    ap.add_argument("--limit", type=int, default=0, help="only the first N lines per language (trial run)")
    a = ap.parse_args()
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer, pipeline

    dev = "mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu"
    print("device:", dev, flush=True)
    model = ParlerTTSForConditionalGeneration.from_pretrained(MODEL).to(dev)
    tok = AutoTokenizer.from_pretrained(MODEL)
    dtok = AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path)
    sr = model.config.sampling_rate
    def load_asr(name: str):
        try:
            return pipeline("automatic-speech-recognition", model=name, device=dev)
        except Exception:
            return pipeline("automatic-speech-recognition", model=name, device="cpu")
    asr_small = load_asr("openai/whisper-small")

    langs = a.langs.split(",")
    lines = [l for l in json.loads(LINES.read_text()) if l["lang"] in langs]
    if a.limit:
        lines = [l for lang in langs for l in [x for x in lines if x["lang"] == lang][: a.limit]]
    report_path = OUT / "qa_report.csv"
    report = {}
    if report_path.exists() and not a.redo:
        for r in csv.DictReader(report_path.open(encoding="utf-8")):
            report[(r["lang"], r["key"])] = r
    todo = [l for l in lines if a.redo or not (OUT / l["lang"] / f"{l['key']}.mp3").exists()
            or report.get((l["lang"], l["key"]), {}).get("ok") != "yes"]
    best: dict = {}
    t0 = time.time()
    for rnd in range(a.rounds):
        if not todo:
            break
        print(f"round {rnd + 1}: {len(todo)} clips", flush=True)
        failed = []
        for lang in langs:
            group = sorted([l for l in todo if l["lang"] == lang], key=lambda l: len(l["text"]))
            for i in range(0, len(group), a.batch):
                chunk = group[i: i + a.batch]
                torch.manual_seed(1000 + rnd * 97 + i)
                d = dtok([describe(lang)] * len(chunk), return_tensors="pt", padding=True).to(dev)
                p = tok([l["text"] for l in chunk], return_tensors="pt", padding=True).to(dev)
                # Cap the audio length to what the longest sentence needs (~86 audio frames per second):
                # stops the model from "babbling" to its huge default limit on a bad seed.
                longest = max(len(norm(l["text"])) for l in chunk)
                cap = int(86 * (2.0 + longest * 0.17)) + 50
                with torch.no_grad():
                    g = model.generate(input_ids=d.input_ids, attention_mask=d.attention_mask,
                                       prompt_input_ids=p.input_ids, prompt_attention_mask=p.attention_mask,
                                       return_dict_in_generate=True, max_new_tokens=cap)
                audios = g.sequences.cpu().numpy()
                lens = getattr(g, "audios_length", None)
                clips = []
                for j, l in enumerate(chunk):
                    raw = audios[j][: int(lens[j])] if lens is not None else audios[j]
                    clips.append(polish(raw, sr))
                asr = asr_small
                heard = asr([{"raw": c, "sampling_rate": sr} for c in clips], batch_size=len(clips),
                            generate_kwargs={"language": WHISPER_LANG[lang], "task": "transcribe",
                                             "max_new_tokens": 120, "no_repeat_ngram_size": 4})
                for l, x, h in zip(chunk, clips, heard):
                    txt = h["text"].strip()
                    err = cer(l["text"], txt, lang)
                    dur = len(x) / sr
                    n = len(norm(l["text"]))
                    gap = longest_gap(x, sr)
                    flaws = []
                    if err > MAX_CER[lang]: flaws.append("words")
                    if dur < 0.25 + n * 0.035 or dur > 1.5 + n * 0.16: flaws.append("length")
                    if gap > 0.5: flaws.append("pause")
                    if clipped(x) > 0.002: flaws.append("distortion")
                    score = err + 0.6 * len(flaws)
                    k = (lang, l["key"])
                    if k not in best or score < best[k][0]:
                        best[k] = (score, x, txt, err, dur, gap, rnd + 1, flaws)
                        path = OUT / lang / f"{l['key']}.mp3"
                        path.parent.mkdir(parents=True, exist_ok=True)
                        path.write_bytes(to_mp3(x, sr))
                    if flaws:
                        failed.append(l)
                    _, _, txt_b, err_b, dur_b, gap_b, r_b, fl_b = best[k]
                    report[k] = {"lang": lang, "key": l["key"], "text": l["text"], "heard": txt_b, "cer": f"{err_b:.3f}",
                                 "seconds": f"{dur_b:.2f}", "gap": f"{gap_b:.2f}", "tries": r_b,
                                 "ok": "yes" if not fl_b else "CHECK:" + "+".join(fl_b)}
                done = sum(1 for v in report.values() if v["ok"] == "yes")
                print(f"  {lang} batch {i // a.batch + 1}: ok so far {done}/{len(lines)}  ({(time.time() - t0) / 60:.1f} min)", flush=True)
                write(report, report_path)
        todo = failed
    write(report, report_path)
    bad = [r for r in report.values() if r["ok"] != "yes"]
    print(f"DONE: {len(report) - len(bad)}/{len(report)} clips passed every check; {len(bad)} flagged", flush=True)
    for r in bad:
        print("  FLAG", r["lang"], r["ok"], r["text"][:60], "| heard:", r["heard"][:60], flush=True)


def write(report: dict, report_path: Path) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    rows = sorted(report.values(), key=lambda r: (r["lang"], r["key"]))
    with report_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["lang", "key", "text", "heard", "cer", "seconds", "gap", "tries", "ok"])
        w.writeheader()
        w.writerows(rows)
    manifest = {}
    for lang_dir in sorted(p for p in OUT.iterdir() if p.is_dir()):
        manifest[lang_dir.name] = sorted(p.stem for p in lang_dir.glob("*.mp3"))
    (OUT / "manifest.json").write_text(json.dumps(manifest))


if __name__ == "__main__":
    main()
