"""
Speaks the promo film's narration (scripts/promo/narration.json) with Qwen3-TTS, a speech
model that runs on this machine's graphics card, and writes one wav a line to
promo/voice/<tag>/ for scripts/narrate.ts to mix into the films.

    python scripts/promo/voice.py [--lang zh] [--speaker Vivian,Serena] [--takes 4]

Each line is spoken --takes times, since the model never says a line the same way twice. A
speech recogniser listens to every take; the one kept is the take that says the right words
(compared by sound, since it writes homophones freely), fits its part of the film, and is
closest to the usual length for that line (neither rushed nor dragged).

Needs an NVIDIA card and: pip install torch torchaudio qwen-tts faster-whisper pypinyin
(torch from https://download.pytorch.org/whl/cu128 for an RTX 50 card).
"""
import argparse, difflib, json, re, sys
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
import librosa
from faster_whisper import WhisperModel
from pypinyin import lazy_pinyin
from qwen_tts import Qwen3TTSModel

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument("--lang", default="zh")
parser.add_argument("--speaker")
parser.add_argument("--instruct")
parser.add_argument("--takes", type=int, default=4)
args = parser.parse_args()

script = json.loads((root / "scripts/promo/narration.json").read_text(encoding="utf-8"))[args.lang]
speakers = (args.speaker or script["speaker"]).split(",")
instruct = script["instruct"] if args.instruct is None else args.instruct

model = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice", device_map="cuda:0", dtype=torch.bfloat16)
ears = WhisperModel("small", device="cpu", compute_type="int8")


def sounds(text: str) -> str:
    """How a sentence sounds: its Chinese as toneless pinyin. Latin words (the project's name) are heard too loosely to compare."""
    return " ".join(lazy_pinyin(re.sub(r"[\W_a-zA-Z]+", "", text)))


def heard(wave: np.ndarray, rate: int) -> str:
    segments, _ = ears.transcribe(librosa.resample(wave, orig_sr=rate, target_sr=16000), language=args.lang, beam_size=5,
                                  initial_prompt="以下是普通话的句子，使用简体中文。" if args.lang == "zh" else None)
    return "".join(s.text for s in segments)


def trimmed(wave: np.ndarray) -> np.ndarray:
    """Without the silence the model leaves before and after."""
    loud = np.flatnonzero(np.abs(wave) > 0.004)
    return wave[loud[0]:loud[-1] + 1] if len(loud) else wave


for speaker in speakers:
    out = root / "promo/voice" / speaker.lower()
    out.mkdir(parents=True, exist_ok=True)
    report = []
    for i, line in enumerate(script["lines"]):
        room = line["until"] - line["at"]
        takes = []
        for seed in range(1, args.takes + 1):
            torch.manual_seed(seed * 7919 + i)
            waves, rate = model.generate_custom_voice(text=line["say"], language=script["language"], speaker=speaker, instruct=instruct)
            wave = trimmed(np.asarray(waves[0], dtype=np.float32))
            said = heard(wave, rate)
            want, got = sounds(line["say"]), sounds(said)
            takes.append({"seed": seed, "wave": wave, "rate": rate, "seconds": len(wave) / rate, "match": difflib.SequenceMatcher(None, want, got).ratio(), "said": said.strip()})
        usual = float(np.median([t["seconds"] for t in takes]))
        best = min(takes, key=lambda t: (t["match"] < 0.95, t["seconds"] > room, abs(t["seconds"] - usual)))
        sf.write(out / f"line{i}.wav", best["wave"], best["rate"])
        for t in takes:
            print(f"{speaker} line {i} take {t['seed']}: {t['seconds']:.2f}s of {room:.1f}s, {t['match']:.0%} heard right{'  <- kept' if t is best else ''}  {t['said']}", flush=True)
        report.append({"line": i, "seconds": round(best["seconds"], 2), "room": room, "match": round(best["match"], 3), "heard": best["said"], "take": best["seed"]})
    (out / "takes.json").write_text(json.dumps({"speaker": speaker, "instruct": instruct, "lines": report}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {out}")
