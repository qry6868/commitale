"""
Speaks the promo film's narration (scripts/promo/narration.json) with Qwen3-TTS, a speech
model that runs on this machine's graphics card, in the manner of a tech channel's
voice-over: fast and unbroken. It writes, to promo/voice/<tag>/, the narration as one track
timed to the film (narration.wav) and when each subtitle shows (takes.json), for
scripts/narrate.ts to put on the films.

    python scripts/promo/voice.py [--lang zh] [--tag narrator] [--speaker Dylan] [--takes 3]
    python scripts/promo/voice.py --lang en --tag narrator-en

Without --speaker the voice is designed from the description in narration.json; with one, it
is that preset voice. The whole script is spoken in one go, so it is one voice in one breath,
--takes times over, since the model never says it the same way twice. A speech recogniser
listens to each take; the one that says the right words is kept, cut into its sentences, and
each sentence is put on its shot. All of it is then played a little faster, by the same
amount, until every sentence starts on time: voice-overs of this kind are sped up, but a
voice that changes speed between sentences stops sounding like a person.

Needs an NVIDIA card, ffmpeg, and: pip install torch torchaudio qwen-tts faster-whisper pypinyin
(torch from https://download.pytorch.org/whl/cu128 for an RTX 50 card).
"""
import argparse, difflib, json, re, subprocess, tempfile
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
import torch
from faster_whisper import WhisperModel
from pypinyin import lazy_pinyin
from qwen_tts import Qwen3TTSModel

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument("--lang", default="zh")
parser.add_argument("--tag")
parser.add_argument("--speaker")
parser.add_argument("--takes", type=int, default=3)
args = parser.parse_args()

script = json.loads((root / "scripts/promo/narration.json").read_text(encoding="utf-8"))[args.lang]
sentences = script["sentences"]
out = root / "promo/voice" / (args.tag or (args.speaker or "narrator").lower())
out.mkdir(parents=True, exist_ok=True)
RATE = 48000
# The least silence between two sentences, how late one may start, and the fastest the take may be played.
GAP, LATE, FASTEST = 0.07, 0.35, 1.5


def units(text: str) -> list[str]:
    """A sentence as the sounds to listen for: a toneless syllable for each Chinese character, and each Latin word whole."""
    found = []
    for part in re.findall(r"[a-zA-Z0-9]+|[\u4e00-\u9fff]", text):
        found.append(part.lower() if part.isascii() else lazy_pinyin(part)[0])
    return found


# What is said: every sentence, without the "|" marks that only split the subtitles.
spoken = [s["say"].replace("|", "") for s in sentences]
wanted = [units(s) for s in spoken]
flat = [u for sentence in wanted for u in sentence]

kind = "CustomVoice" if args.speaker else "VoiceDesign"
model = Qwen3TTSModel.from_pretrained(f"Qwen/Qwen3-TTS-12Hz-1.7B-{kind}", device_map="cuda:0", dtype=torch.bfloat16)
ears = WhisperModel("small", device="cpu", compute_type="int8")


def listen(wave: np.ndarray, rate: int):
    """The sounds heard in a take and when each is said, a character at a time."""
    segments, _ = ears.transcribe(librosa.resample(wave, orig_sr=rate, target_sr=16000), language=args.lang, beam_size=5, word_timestamps=True,
                                  condition_on_previous_text=False, initial_prompt="以下是普通话的句子，使用简体中文。" if args.lang == "zh" else None)
    heard = []
    for segment in segments:
        for word in segment.words:
            parts = units(word.word)
            for i, part in enumerate(parts):
                step = (word.end - word.start) / len(parts)
                heard.append((part, word.start + i * step, word.start + (i + 1) * step))
    return heard


def moments(heard) -> tuple[float, list[tuple[float, float]]]:
    """How much of the script was heard, and when each of its sounds is said (None where it was not heard)."""
    match = difflib.SequenceMatcher(None, flat, [h[0] for h in heard], autojunk=False)
    when = [None] * len(flat)
    for a, b, size in match.get_matching_blocks():
        for k in range(size):
            when[a + k] = (heard[b + k][1], heard[b + k][2])
    return match.ratio(), when


takes = []
for seed in range(1, args.takes + 1):
    torch.manual_seed(seed * 7919)
    text = ("" if args.lang == "zh" else " ").join(spoken)
    if args.speaker:
        waves, rate = model.generate_custom_voice(text=text, language=script["language"], speaker=args.speaker, instruct=script["instruct"])
    else:
        waves, rate = model.generate_voice_design(text=text, language=script["language"], instruct=script["design"])
    wave = np.asarray(waves[0], dtype=np.float32)
    ratio, when = moments(listen(wave, rate))
    # Every sentence needs its first and last sound found, or it cannot be cut out.
    edges, at = [], 0
    for sentence in wanted:
        first = next((when[i] for i in range(at, at + len(sentence)) if when[i]), None)
        last = next((when[i] for i in range(at + len(sentence) - 1, at - 1, -1) if when[i]), None)
        edges.append((first[0], last[1]) if first and last else None)
        at += len(sentence)
    whole = all(edges)
    print(f"take {seed}: {len(wave) / rate:.1f}s, {ratio:.0%} heard right, {'every sentence found' if whole else 'a sentence was lost'}", flush=True)
    takes.append({"seed": seed, "wave": wave, "rate": rate, "ratio": ratio, "when": when, "edges": edges, "whole": whole})

usable = [t for t in takes if t["whole"]]
if not usable:
    raise SystemExit("No take had every sentence in it. Run again, or with more --takes.")
best = max(usable, key=lambda t: t["ratio"])
wave, rate = best["wave"], best["rate"]
sf.write(out / "take.wav", wave, rate)


def quiet_cut(a: float, b: float) -> float:
    """The quietest moment between two sentences, to cut at."""
    lo, hi = int(max(0, a - 0.05) * rate), int(min(len(wave) / rate, b + 0.05) * rate)
    if hi - lo < 400:
        return (a + b) / 2
    level = np.convolve(np.abs(wave[lo:hi]), np.ones(240) / 240, mode="same")
    return (lo + int(np.argmin(level))) / rate


cuts = [0.0] + [quiet_cut(best["edges"][i][1], best["edges"][i + 1][0]) for i in range(len(sentences) - 1)] + [len(wave) / rate]
clips, at = [], 0
for i, sentence in enumerate(sentences):
    piece = wave[int(cuts[i] * rate):int(cuts[i + 1] * rate)]
    loud = np.flatnonzero(np.abs(piece) > 0.006)
    start = cuts[i] + loud[0] / rate
    piece = piece[loud[0]:loud[-1] + 1]
    # When each subtitle of the sentence begins, on the clip's own clock: where its first sound was heard.
    shows, n = [], at
    for part in sentence["say"].split("|"):
        heard_at = next((best["when"][k][0] for k in range(n, at + len(wanted[i])) if best["when"][k]), None)
        shows.append({"text": re.sub(r"commit tale", "commitale", re.sub(r"Commit Tale", "Commitale", part)).strip("，。、？！,. "), "at": max(0.0, (heard_at if heard_at is not None else start) - start)})
        n += len(units(part))
    shows[0]["at"] = 0.0
    clips.append({"wave": piece, "seconds": len(piece) / rate, "shows": shows, "anchor": sentence["at"]})
    at += len(wanted[i])


def laid_out(tempo: float):
    """Where each sentence falls when the take is played `tempo` times faster: none before its shot, none over another."""
    starts, free = [], 0.0
    for clip in clips:
        start = max(clip["anchor"], free)
        starts.append(start)
        free = start + clip["seconds"] / tempo + GAP
    return starts, free - GAP


tempo = 1.0
while tempo < FASTEST:
    starts, end = laid_out(tempo)
    if end <= script["ends"] and all(s - c["anchor"] <= LATE for s, c in zip(starts, clips)):
        break
    tempo = round(tempo + 0.01, 2)
starts, end = laid_out(tempo)

track = np.zeros(int((end + 1) * RATE), dtype=np.float32)
events = []
with tempfile.TemporaryDirectory() as tmp:
    for i, (clip, start) in enumerate(zip(clips, starts)):
        raw, fast = Path(tmp) / f"{i}.wav", Path(tmp) / f"{i}-fast.wav"
        sf.write(raw, clip["wave"], rate)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-af", f"rubberband=tempo={tempo}:pitchq=quality:formant=preserved", "-ar", str(RATE), "-ac", "1", str(fast)], check=True)
        piece, _ = sf.read(fast, dtype="float32")
        track[int(start * RATE):int(start * RATE) + len(piece)] += piece
        clip_end = start + len(piece) / RATE
        for k, show in enumerate(clip["shows"]):
            begin = start + show["at"] / tempo
            until = start + clip["shows"][k + 1]["at"] / tempo if k + 1 < len(clip["shows"]) else clip_end + 0.12
            events.append({"from": round(begin, 2), "to": round(until, 2), "text": show["text"]})
sf.write(out / "narration.wav", track, RATE)


natural = len(flat) / sum(c["seconds"] for c in clips)
(out / "takes.json").write_text(json.dumps({
    "voice": args.speaker or script["design"], "take": best["seed"], "heard": round(best["ratio"], 3), "tempo": tempo,
    "sounds_a_second": round(natural * tempo, 2), "ends": round(end, 2),
    "sentences": [{"at": round(s, 2), "anchor": c["anchor"], "seconds": round(c["seconds"] / tempo, 2)} for s, c in zip(starts, clips)], "subtitles": events,
}, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"kept take {best['seed']}: said at {natural:.1f} sounds a second, played {tempo}x = {natural * tempo:.1f}; ends at {end:.1f}s")
for s, c in zip(starts, clips):
    print(f"  {s:5.2f}-{s + c['seconds'] / tempo:5.2f} (shot at {c['anchor']:5.2f}) {''.join(x['text'] for x in c['shows'])}")
print(f"Wrote {out}")
