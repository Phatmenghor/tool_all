"""Category 30: Audio Tools (cat_audio). 14 tools on ffmpeg / ffprobe (argument lists, shell=False, temp dir only), plus a pure-Python WAV path for the waveform,
spectrogram and inspector tools. No network and no AI."""
from __future__ import annotations

import io
import math
import re
import wave

import numpy as np

from . import av_common as av
from . import xkit
from .gif_common import zip_bytes
from .xkit import binary, boolean, err, num, rep, sel, stem_of, text, tool

CAT = "audio"
xkit.group_limits(CAT, {
    "convert": "Upload MP3, WAV, FLAC, OGG, M4A, AAC, OPUS or WMA files (the file's real content is checked, so a renamed file is refused). Audio can be up to 60 minutes. Files are processed on our server with ffmpeg and deleted shortly afterwards.",
    "edit": "Upload MP3, WAV, FLAC, OGG, M4A, AAC, OPUS or WMA files of up to 60 minutes (10 minutes for reverse). Editing re-encodes lossy formats, so quality can drop slightly. Files are deleted shortly after processing.",
    "analyze": "Upload MP3, WAV, FLAC, OGG, M4A, AAC, OPUS or WMA files. Images use the first 30 minutes (10 minutes for a spectrogram). Files are read on our server, never shared, and deleted shortly afterwards.",
})
AUDIO_EXTS = [".mp3", ".wav", ".flac", ".ogg", ".m4a", ".aac", ".opus", ".wma"]
AUD_KINDS = ("wav", "mp3", "flac", "ogg", "mp4", "wma", "aac")
FILE1 = xkit.files_spec("Audio file", AUDIO_EXTS, 1, 1, AUD_KINDS)
FILES_MANY = xkit.files_spec("Audio files (2 to 20)", AUDIO_EXTS, 2, 20, AUD_KINDS)
FMT = {"mp3": (".mp3", "audio/mpeg", ["-c:a", "libmp3lame"]), "wav": (".wav", "audio/wav", ["-c:a", "pcm_s16le"]), "flac": (".flac", "audio/flac", ["-c:a", "flac"]), "ogg": (".ogg", "audio/ogg", ["-c:a", "libvorbis"]),
       "m4a": (".m4a", "audio/mp4", ["-c:a", "aac"]), "opus": (".opus", "audio/opus", ["-c:a", "libopus"]), "aac": (".aac", "audio/aac", ["-c:a", "aac", "-f", "adts"]), "m4r": (".m4r", "audio/x-m4r", ["-c:a", "aac", "-f", "ipod"])}
LOSSY = {"mp3", "ogg", "m4a", "opus", "aac", "m4r"}
FMT_OPTS = [("mp3", "MP3"), ("wav", "WAV (lossless)"), ("flac", "FLAC (lossless)"), ("ogg", "OGG Vorbis"), ("m4a", "M4A (AAC)"), ("opus", "OPUS"), ("aac", "AAC (ADTS)")]
SAME_OPTS = [("same", "Same format as the original")] + FMT_OPTS
BR_OPTS = [(str(k), f"{k} kbps") for k in (32, 48, 64, 96, 128, 160, 192, 256, 320)]
SR_OPTS = [("0", "Keep original")] + [(str(k), f"{k / 1000:g} kHz") for k in (8000, 16000, 22050, 32000, 44100, 48000)]
OPUS_RATES = (8000, 12000, 16000, 24000, 48000)


def same_fmt(name: str, data: bytes) -> str:
    ext = re.sub(r"[^a-z0-9.]", "", (name or "").lower().rsplit(".", 1)[-1] if "." in (name or "") else "")
    kind = xkit.sniff(data)
    if ext == "opus":
        return "opus"
    if ext in ("m4a", "mp4") or kind == "mp4":
        return "m4a"
    return {"wav": "wav", "mp3": "mp3", "flac": "flac", "ogg": "ogg", "aac": "aac", "wma": "mp3"}.get(kind or "", "mp3")


def pick_fmt(p, files_in, key="to") -> str:
    v = p[key]
    return same_fmt(files_in[0][0], files_in[0][1]) if v == "same" else v


def enc_args(fmt: str, kbps: int = 192, sr: int = 0, ch: int = 0) -> list[str]:
    a = list(FMT[fmt][2])
    if fmt in LOSSY:
        a += ["-b:a", f"{int(kbps)}k"]
    if fmt == "ogg":
        sr = max(sr or 44100, 32000)
    if sr:
        a += ["-ar", str(48000 if fmt == "opus" and sr not in OPUS_RATES else sr)]
    if ch:
        a += ["-ac", str(ch)]
    return a


def encode(tmp: str, src: str, fmt: str, *, kbps=192, sr=0, ch=0, af: str | None = None, pre=(), post=(), out_stem="out", timeout=av.FFMPEG_TIMEOUT) -> str:
    out = f"{out_stem}{FMT[fmt][0]}"
    cmd = [*pre, "-i", src, "-map", "0:a:0", *(["-af", af] if af else []), *enc_args(fmt, kbps, sr, ch), *post, out]
    av.run(cmd, tmp, timeout)
    return out


def finish(p, tmp, out, files_in, suffix, fmt, limits, meta=None):
    data = av.read(tmp, out, limits)
    return binary(p, data, f"{stem_of(files_in)}-{suffix}{FMT[fmt][0]}", FMT[fmt][1], limits, {**(meta or {}), "format": fmt, "bytes": len(data)})


def open_one(tmp, files_in, max_s=av.MAX_AUDIO_S):
    av.need()
    (src,) = av.stage(tmp, files_in)
    return src, av.check_audio(av.probe(tmp, src), max_s)


def hex6(s: str, label: str) -> tuple:
    m = re.fullmatch(r"#?([0-9a-fA-F]{6})", str(s).strip())
    if not m:
        raise err("INVALID_COLOR", f"{label} must be a hex colour like #2563eb.")
    h = m.group(1)
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def fade_filters(dur: float, fin: float, fout: float, curve: str = "tri") -> list[str]:
    out = []
    if fin + fout > dur + 1e-6:
        raise err("FADE_TOO_LONG", f"The fades ({fin + fout:g} s together) are longer than the audio ({dur:.2f} s).")
    if fin > 0:
        out.append(f"afade=t=in:st=0:d={fin:.3f}:curve={curve}")
    if fout > 0:
        out.append(f"afade=t=out:st={dur - fout:.3f}:d={fout:.3f}:curve={curve}")
    return out


def atempo_chain(speed: float) -> str:
    """atempo accepts 0.5 to 100 per stage; chain stages so any factor works."""
    parts, s = [], speed
    while s > 2.0 + 1e-9:
        parts.append("atempo=2.0")
        s /= 2.0
    while s < 0.5 - 1e-9:
        parts.append("atempo=0.5")
        s /= 0.5
    parts.append(f"atempo={s:.5f}")
    return ",".join(parts)


# ------------------------------------------------------------------ pure WAV
def wav_decode(data: bytes, max_samples: int = 80_000_000):
    """(float32 array [frames, channels] in -1..1, sample_rate, bits). Raises ValueError for anything the stdlib cannot read (float WAV, compressed WAV)."""
    try:
        w = wave.open(io.BytesIO(data))
    except (wave.Error, EOFError):
        raise ValueError("not a PCM wav") from None
    with w:
        ch, sw, sr, n = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
        if n * ch > max_samples:
            raise ValueError("too long for the built-in reader")
        raw = w.readframes(n)
    if sw == 1:
        a = (np.frombuffer(raw, dtype=np.uint8).astype(np.float32) - 128) / 128
    elif sw == 2:
        a = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768
    elif sw == 3:
        b = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 3).astype(np.int32)
        v = b[:, 0] | (b[:, 1] << 8) | (b[:, 2] << 16)
        v = np.where(v >= 1 << 23, v - (1 << 24), v)
        a = v.astype(np.float32) / (1 << 23)
    elif sw == 4:
        a = np.frombuffer(raw, dtype="<i4").astype(np.float32) / 2147483648
    else:
        raise ValueError("unsupported width")
    a = a[: (len(a) // ch) * ch].reshape(-1, ch)
    return a, sr, sw * 8


def synth_wav(seconds=2.0, sr=44100, freqs=(440.0,), amp=0.5) -> bytes:
    """A pure-tone 16-bit WAV (one frequency per channel). Used by the tests and always available."""
    t = np.arange(int(seconds * sr)) / sr
    cols = [np.sin(2 * np.pi * f * t) * amp for f in freqs]
    pcm = (np.stack(cols, axis=1) * 32767).astype("<i2")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(len(freqs))
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())
    return buf.getvalue()


def db(x: float) -> float:
    return 20 * math.log10(max(x, 1e-9))


def decode_mono(tmp, name, data, sr_out, max_s):
    """Mono float array and its sample rate. Plain PCM WAV is read directly; everything else goes through ffmpeg."""
    if xkit.sniff(data) == "wav":
        try:
            a, sr, _ = wav_decode(data)
            if len(a) / sr > max_s:
                raise err("MEDIA_TOO_LONG", f"The audio is longer than the {max_s // 60} minutes allowed for this tool.")
            return a.mean(axis=1), sr
        except ValueError:
            pass
    av.need()
    av.run(["-i", name, "-map", "0:a:0", "-t", str(max_s), "-ac", "1", "-ar", str(sr_out), "-f", "s16le", "pcm.raw"], tmp, av.FFMPEG_TIMEOUT)
    raw = av.read(tmp, "pcm.raw")
    return np.frombuffer(raw[: len(raw) // 2 * 2], dtype="<i2").astype(np.float32) / 32768, sr_out


# ------------------------------------------------------------------ 1
@tool(CAT, "audio-format-converter", "convert", "Audio Format Converter", "ឧបករណ៍បំលែងទម្រង់សំឡេង",
      "Convert audio between MP3, WAV, FLAC, OGG, M4A, OPUS and AAC with your choice of bitrate, sample rate and channels.",
      "បំលែងសំឡេងរវាង MP3 WAV FLAC OGG M4A OPUS និង AAC ជាមួយការជ្រើសរើស bitrate sample rate និងឆានែល។",
      [sel("to", "Convert to", "mp3", FMT_OPTS), sel("bitrate", "Bitrate (lossy formats)", "192", BR_OPTS), sel("samplerate", "Sample rate", "0", SR_OPTS), sel("channels", "Channels", "0", [("0", "Keep original"), ("1", "Mono"), ("2", "Stereo")])], FILE1, "audio")
def audio_format_converter(p, files_in, limits):
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        out = encode(tmp, src, p["to"], kbps=int(p["bitrate"]), sr=int(p["samplerate"]), ch=int(p["channels"]))
        return finish(p, tmp, out, files_in, "converted", p["to"], limits, {"from": info["format"], "durationSeconds": round(info["duration"], 2)})


# ------------------------------------------------------------------ 2
@tool(CAT, "audio-trimmer-cutter", "edit", "Audio Trimmer & Cutter", "ឧបករណ៍កាត់សំឡេង",
      "Cut an audio clip between a start and end time, with an optional fade-in and fade-out.",
      "កាត់ក្លីបសំឡេងរវាងម៉ោងចាប់ផ្តើម និងបញ្ចប់ ជាមួយ fade-in និង fade-out ជាជម្រើស។",
      [text("start", "Start time (e.g. 0:30 or 12.5)", "0:00", "0:30", "0:00"), text("end", "End time (empty = to the end)", "", "1:45", "0:01"), sel("to", "Save as", "same", SAME_OPTS), num("fade_in", "Fade in (seconds)", 0.0, 0, 30), num("fade_out", "Fade out (seconds)", 0.0, 0, 30)], FILE1, "audio")
def audio_trimmer_cutter(p, files_in, limits):
    fmt = pick_fmt(p, files_in)
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        dur = info["duration"]
        s = av.parse_ts(p["start"], "Start time")
        e = av.parse_ts(p["end"], "End time", allow_empty=True)
        e = dur if e is None else min(e, dur)
        if s >= e - 0.01:
            raise err("INVALID_RANGE", f"The end must be after the start. The file is {av.fmt_ts(dur)} long.")
        seg = e - s
        af = ",".join([f"atrim=start={s:.3f}:end={e:.3f}", "asetpts=PTS-STARTPTS", *fade_filters(seg, p["fade_in"], p["fade_out"])])
        out = encode(tmp, src, fmt, af=af)
        return finish(p, tmp, out, files_in, "trimmed", fmt, limits, {"startSeconds": round(s, 2), "endSeconds": round(e, 2), "clipSeconds": round(seg, 2)})


# ------------------------------------------------------------------ 3
@tool(CAT, "audio-merger-joiner", "edit", "Audio Merger & Joiner", "ឧបករណ៍ភ្ជាប់ឯកសារសំឡេង",
      "Join 2 to 20 audio files into one, in the order you upload them, with an optional crossfade between tracks.",
      "ភ្ជាប់ឯកសារសំឡេង 2 ដល់ 20 ជាមួយគ្នា តាមលំដាប់ដែលអ្នកអាប់ឡូត ជាមួយ crossfade រវាងបទជាជម្រើស។",
      [sel("to", "Save as", "mp3", FMT_OPTS), sel("bitrate", "Bitrate (lossy formats)", "192", BR_OPTS), num("crossfade", "Crossfade between tracks (seconds, 0 = none)", 0.0, 0, 10)], FILES_MANY, "audio")
def audio_merger_joiner(p, files_in, limits):
    av.need()
    with av.workdir() as tmp:
        names = av.stage(tmp, files_in)
        infos = [av.check_audio(av.probe(tmp, n)) for n in names]
        total = sum(i["duration"] for i in infos)
        if total > av.MAX_AUDIO_S:
            raise err("MEDIA_TOO_LONG", f"The joined audio would be {total / 60:.0f} minutes. The limit is {av.MAX_AUDIO_S // 60} minutes.")
        cf, n = p["crossfade"], len(names)
        if cf > 0:
            for k, i in enumerate(infos):
                if i["duration"] <= cf * (2 if 0 < k < n - 1 else 1) + 0.05:
                    raise err("CROSSFADE_TOO_LONG", f"Track {k + 1} is too short for a {cf:g} second crossfade.")
        norm = [f"[{i}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a{i}]" for i in range(n)]
        if cf > 0:
            chain, prev = [], "a0"
            for i in range(1, n):
                nxt = f"x{i}" if i < n - 1 else "out"
                chain.append(f"[{prev}][a{i}]acrossfade=d={cf:.3f}:c1=tri:c2=tri[{nxt}]")
                prev = nxt
            fc = ";".join(norm + chain)
        else:
            fc = ";".join(norm + ["".join(f"[a{i}]" for i in range(n)) + f"concat=n={n}:v=0:a=1[out]"])
        out = f"out{FMT[p['to']][0]}"
        ins = [x for nm in names for x in ("-i", nm)]
        av.run([*ins, "-filter_complex", fc, "-map", "[out]", *enc_args(p["to"], int(p["bitrate"])), out], tmp, av.FFMPEG_TIMEOUT)
        data = av.read(tmp, out, limits)
        return binary(p, data, f"joined-{n}-tracks{FMT[p['to']][0]}", FMT[p["to"]][1], limits, {"tracks": n, "totalSeconds": round(total - cf * (n - 1), 2), "bytes": len(data)})


# ------------------------------------------------------------------ 4
_PRESET = {"voice": (32, 1, 22050, "Voice / podcast: 32 kbps mono"), "small": (64, 0, 44100, "Small: 64 kbps"), "standard": (128, 0, 44100, "Standard: 128 kbps"), "high": (192, 0, 44100, "High quality: 192 kbps")}


@tool(CAT, "audio-compressor-size-reducer", "convert", "Audio Compressor & Size Reducer", "ឧបករណ៍បង្រួមទំហំសំឡេង",
      "Make an audio file smaller with a quality preset, or aim for a target size in megabytes.",
      "ធ្វើឱ្យឯកសារសំឡេងតូចជាងមុនដោយការកំណត់ទុកជាមុន ឬផ្តោតលើទំហំគោលដៅជា MB។",
      [sel("mode", "How to shrink", "preset", [("preset", "Quality preset"), ("target", "Target size")]), sel("preset", "Preset", "small", [(k, v[3]) for k, v in _PRESET.items()]), num("target_mb", "Target size (MB)", 1.0, 0.05, 500), sel("to", "Save as", "mp3", [("mp3", "MP3"), ("ogg", "OGG Vorbis"), ("opus", "OPUS"), ("m4a", "M4A (AAC)")])], FILE1, "audio")
def audio_compressor_size_reducer(p, files_in, limits):
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        if p["mode"] == "preset":
            kb, ch, sr, _ = _PRESET[p["preset"]]
        else:
            kb, ch, sr = int(av.target_bitrate_kbps(p["target_mb"], info["duration"])), 0, 0
            if kb < 8:
                raise err("TARGET_TOO_SMALL", f"{p['target_mb']:g} MB is too small for {info['duration'] / 60:.1f} minutes of audio. Choose a larger size.")
            kb = min(kb, 320)
            if kb < 32:
                ch, sr = 1, 22050
        out = encode(tmp, src, p["to"], kbps=kb, sr=sr, ch=ch)
        data = av.read(tmp, out, limits)
        return binary(p, data, f"{stem_of(files_in)}-small{FMT[p['to']][0]}", FMT[p["to"]][1], limits, {"bitrateKbps": kb, "originalBytes": len(files_in[0][1]), "bytes": len(data), "savedPercent": round((1 - len(data) / len(files_in[0][1])) * 100, 1)})


# ------------------------------------------------------------------ 5
def _loudnorm_two_pass(tmp, src, target, tp, sr):
    r = av.run(["-i", src, "-map", "0:a:0", "-af", f"loudnorm=I={target}:TP={tp}:LRA=11:print_format=json", "-f", "null", "-"], tmp, av.FFMPEG_TIMEOUT, loglevel="info")
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", r.stderr, re.S)
    if not m:
        raise err("MEDIA_ERROR", "The loudness of the file could not be measured. It may be too short or silent.")
    import json
    j = json.loads(m.group(0))
    vals = {k: j[k] for k in ("input_i", "input_tp", "input_lra", "input_thresh", "target_offset")}
    if any(str(v) in ("-inf", "inf", "nan") for v in vals.values()):
        raise err("SILENT_AUDIO", "The audio is silent, so it cannot be normalised.")
    af = (f"loudnorm=I={target}:TP={tp}:LRA=11:measured_I={vals['input_i']}:measured_TP={vals['input_tp']}:measured_LRA={vals['input_lra']}:measured_thresh={vals['input_thresh']}:offset={vals['target_offset']}:linear=true")
    return af, vals


@tool(CAT, "audio-volume-normalizer-booster", "edit", "Audio Volume Normalizer & Booster", "ឧបករណ៍ធ្វើឱ្យសំឡេងឆ្លាស់ និងបង្កើនកម្រិត",
      "Raise or lower the volume by decibels, normalise to a target loudness (EBU R128 LUFS), or bring the loudest peak to a set level.",
      "បង្កើន ឬបន្ថយកម្រិតសំឡេងជាដេស៊ីបែល ធ្វើឱ្យស្មើតាមកម្រិតខ្លាំងគោលដៅ (EBU R128 LUFS) ឬនាំកំពូលខ្លាំងបំផុតទៅកម្រិតកំណត់។",
      [sel("mode", "Method", "gain", [("gain", "Change volume by dB"), ("loudnorm", "Normalise loudness (LUFS)"), ("peak", "Normalise the peak")]), num("gain_db", "Gain (dB, + louder, - quieter)", 6.0, -40, 40), num("target_lufs", "Target loudness (LUFS)", -16.0, -30, -5), num("peak_db", "Target peak (dBFS)", -1.0, -20, 0),
       sel("to", "Save as", "same", SAME_OPTS), boolean("limit", "Prevent clipping when boosting", True)], FILE1, "audio")
def audio_volume_normalizer_booster(p, files_in, limits):
    fmt = pick_fmt(p, files_in)
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        sr = int(float(info["audio"].get("sample_rate") or 44100))
        meta = {"mode": p["mode"]}
        if p["mode"] == "gain":
            gain = p["gain_db"]
            af = f"volume={gain:.2f}dB" + (",alimiter=limit=0.97:level=false" if p["limit"] and gain > 0 else "")
        elif p["mode"] == "loudnorm":
            af, vals = _loudnorm_two_pass(tmp, src, f"{p['target_lufs']:.1f}", "-1.5", sr)
            meta.update({"measuredLufs": float(vals["input_i"]), "measuredTruePeakDb": float(vals["input_tp"]), "targetLufs": p["target_lufs"]})
        else:
            r = av.run(["-i", src, "-map", "0:a:0", "-af", "volumedetect", "-f", "null", "-"], tmp, av.FFMPEG_TIMEOUT, loglevel="info")
            m = re.search(r"max_volume:\s*(-?[\d.]+) dB", r.stderr)
            if not m or float(m.group(1)) <= -90:
                raise err("SILENT_AUDIO", "The audio is silent, so it cannot be normalised.")
            gain = p["peak_db"] - float(m.group(1))
            af = f"volume={gain:.2f}dB"
            meta.update({"measuredPeakDb": float(m.group(1)), "appliedGainDb": round(gain, 2)})
        out = encode(tmp, src, fmt, kbps=192, af=af, sr=(sr if p["mode"] == "loudnorm" and sr in (8000, 11025, 16000, 22050, 24000, 32000, 44100, 48000) else (48000 if p["mode"] == "loudnorm" else 0)))
        return finish(p, tmp, out, files_in, "volume", fmt, limits, meta)


# ------------------------------------------------------------------ 6
@tool(CAT, "audio-speed-pitch-changer", "edit", "Audio Speed & Pitch Changer", "ឧបករណ៍ប្តូរល្បឿន និងកម្រិតសំឡេង",
      "Speed audio up or slow it down from 0.5x to 2x, keeping the pitch the same or letting the pitch change with the speed.",
      "ធ្វើឱ្យសំឡេងលឿន ឬយឺតពី 0.5x ដល់ 2x ដោយរក្សាកម្រិតសំឡេងដដែល ឬឱ្យកម្រិតប្តូរតាមល្បឿន។",
      [num("speed", "Speed (0.5 = half, 2 = double)", 1.25, 0.5, 2.0), sel("pitch", "Pitch", "keep", [("keep", "Keep the pitch (tempo only)"), ("change", "Pitch changes with the speed")]), sel("to", "Save as", "same", SAME_OPTS)], FILE1, "audio")
def audio_speed_pitch_changer(p, files_in, limits):
    fmt = pick_fmt(p, files_in)
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        sr = int(float(info["audio"].get("sample_rate") or 44100))
        s = p["speed"]
        af = atempo_chain(s) if p["pitch"] == "keep" else f"asetrate={int(sr * s)},aresample={sr}"
        out = encode(tmp, src, fmt, af=af)
        return finish(p, tmp, out, files_in, f"speed-{s:g}x", fmt, limits, {"speed": s, "pitch": p["pitch"], "originalSeconds": round(info["duration"], 2), "expectedSeconds": round(info["duration"] / s, 2)})


# ------------------------------------------------------------------ 7
@tool(CAT, "audio-reverse-loop-maker", "edit", "Audio Reverse & Loop Maker", "ឧបករណ៍បញ្ច្រាស និងធ្វើសំឡេងឡើងវិញ",
      "Play audio backwards, or repeat it a number of times for a seamless loop.",
      "ចាក់សំឡេងថយក្រោយ ឬធ្វើវាម្តងទៀតច្រើនដងសម្រាប់ loop ដែលបន្តគ្នា។",
      [sel("mode", "What to do", "reverse", [("reverse", "Reverse"), ("loop", "Repeat (loop)")]), num("times", "Total plays when looping (2 to 20)", 3, 2, 20), sel("to", "Save as", "same", SAME_OPTS)], FILE1, "audio")
def audio_reverse_loop_maker(p, files_in, limits):
    fmt = pick_fmt(p, files_in)
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in, 600 if p["mode"] == "reverse" else av.MAX_AUDIO_S)
        if p["mode"] == "reverse":
            out = encode(tmp, src, fmt, af="areverse")
            return finish(p, tmp, out, files_in, "reversed", fmt, limits, {"seconds": round(info["duration"], 2)})
        n = p["times"]
        if info["duration"] * n > av.MAX_AUDIO_S:
            raise err("MEDIA_TOO_LONG", f"{n} plays would be {info['duration'] * n / 60:.0f} minutes. The limit is {av.MAX_AUDIO_S // 60} minutes.")
        out = encode(tmp, src, fmt, pre=["-stream_loop", str(n - 1)], post=["-t", f"{info['duration'] * n:.3f}"])
        return finish(p, tmp, out, files_in, f"loop-x{n}", fmt, limits, {"plays": n, "seconds": round(info["duration"] * n, 2)})


# ------------------------------------------------------------------ 8
def parse_silences(stderr: str, dur: float):
    starts = [float(x) for x in re.findall(r"silence_start:\s*(-?[\d.]+)", stderr)]
    ends = [(float(a), float(b)) for a, b in re.findall(r"silence_end:\s*(-?[\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)", stderr)]
    out = []
    for i, s in enumerate(starts):
        e = ends[i][0] if i < len(ends) else dur
        out.append((max(s, 0.0), min(e, dur)))
    return out


def sounds_from_silences(sil, dur, min_len=0.1):
    pos, segs = 0.0, []
    for s, e in sil:
        if s - pos >= min_len:
            segs.append((pos, s))
        pos = max(pos, e)
    if dur - pos >= min_len:
        segs.append((pos, dur))
    return segs


@tool(CAT, "audio-silence-trimmer-splitter", "edit", "Audio Silence Trimmer & Splitter", "ឧបករណ៍កាត់ភាពស្ងាត់ និងបំបែកសំឡេង",
      "Find silence in audio and trim it from the start and end, remove silence inside, split the file at silences into a ZIP, or just list where the silences are.",
      "រកភាពស្ងាត់ក្នុងសំឡេង ហើយកាត់ចេញពីដើម និងចុង លុបភាពស្ងាត់ខាងក្នុង បំបែកឯកសារតាមភាពស្ងាត់ជា ZIP ឬគ្រាន់តែបង្ហាញកន្លែងស្ងាត់។",
      [sel("mode", "What to do", "ends", [("ends", "Trim silence at the start and end"), ("all", "Remove all silence"), ("split", "Split at silences (ZIP)"), ("report", "Only list the silences")]), num("threshold", "Silence threshold (dB, lower = stricter)", -40, -80, -10), num("min_silence", "Shortest silence to catch (seconds)", 0.5, 0.1, 10), sel("to", "Save as", "same", SAME_OPTS)], FILE1, "audio|zip|json")
def audio_silence_trimmer_splitter(p, files_in, limits):
    fmt = pick_fmt(p, files_in)
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        th, ms, dur = f"{p['threshold']}dB", p["min_silence"], info["duration"]
        if p["mode"] in ("report", "split"):
            r = av.run(["-nostats", "-i", src, "-map", "0:a:0", "-af", f"silencedetect=noise={th}:d={ms}", "-f", "null", "-"], tmp, av.FFMPEG_TIMEOUT, loglevel="info")
            sil = parse_silences(r.stderr, dur)
            if p["mode"] == "report":
                rows = [{"#": i + 1, "from": av.fmt_ts(s), "to": av.fmt_ts(e), "length seconds": f"{e - s:.2f}"} for i, (s, e) in enumerate(sil)]
                return rep(p, {"answer": f"{len(sil)} silent part(s), {sum(e - s for s, e in sil):.1f} s of {dur:.1f} s", "silentParts": len(sil), "silentSeconds": f"{sum(e - s for s, e in sil):.2f}", "totalSeconds": f"{dur:.2f}", "silences": rows}, limits)
            segs = sounds_from_silences(sil, dur)
            if not segs:
                raise err("ALL_SILENT", "No sound was found above that threshold. Try a higher (less negative) threshold.")
            if len(segs) > 60:
                raise err("TOO_MANY_PARTS", f"This would make {len(segs)} files. The limit is 60. Use a longer minimum silence.")
            members = []
            for i, (s, e) in enumerate(segs, 1):
                o = encode(tmp, src, fmt, af=f"atrim=start={s:.3f}:end={e:.3f},asetpts=PTS-STARTPTS", out_stem=f"seg{i}")
                members.append((f"{stem_of(files_in)}-part{i:02d}{FMT[fmt][0]}", av.read(tmp, o)))
            data = zip_bytes(members)
            return binary(p, data, f"{stem_of(files_in)}-split.zip", "application/zip", limits, {"parts": len(members), "bytes": len(data)})
        base = f"silenceremove=start_periods=1:start_threshold={th}:start_duration=0.05"
        if p["mode"] == "ends":
            af = f"{base},areverse,{base},areverse"
        else:
            r = av.run(["-nostats", "-i", src, "-map", "0:a:0", "-af", f"silencedetect=noise={th}:d={ms}", "-f", "null", "-"], tmp, av.FFMPEG_TIMEOUT, loglevel="info")
            segs = sounds_from_silences(parse_silences(r.stderr, dur), dur)
            if not segs:
                raise err("ALL_SILENT", "No sound was found above that threshold. Try a higher (less negative) threshold.")
            if len(segs) > 200:
                raise err("TOO_MANY_PARTS", f"This would join {len(segs)} pieces. The limit is 200. Use a longer minimum silence.")
            parts = [f"[x{i}]atrim=start={s:.3f}:end={e:.3f},asetpts=PTS-STARTPTS[a{i}]" for i, (s, e) in enumerate(segs)]
            if len(segs) == 1:
                af = parts[0].replace("[x0]", "").replace("[a0]", "")
            else:
                af = f"asplit={len(segs)}" + "".join(f"[x{i}]" for i in range(len(segs))) + ";" + ";".join(parts) + ";" + "".join(f"[a{i}]" for i in range(len(segs))) + f"concat=n={len(segs)}:v=0:a=1"
        out = encode(tmp, src, fmt, af=af)
        data = av.read(tmp, out, limits)
        new = av.probe(tmp, out)["duration"] or 0
        if new < 0.05:
            raise err("ALL_SILENT", "Nothing was left after removing silence. Try a higher (less negative) threshold.")
        return binary(p, data, f"{stem_of(files_in)}-trimmed{FMT[fmt][0]}", FMT[fmt][1], limits, {"beforeSeconds": round(dur, 2), "afterSeconds": round(new, 2), "removedSeconds": round(dur - new, 2), "format": fmt})


# ------------------------------------------------------------------ 9
@tool(CAT, "audio-fade-in-out-editor", "edit", "Audio Fade In & Out Editor", "ឧបករណ៍បន្ថែម Fade-in និង Fade-out សំឡេង",
      "Add a smooth fade-in at the start and a fade-out at the end of an audio file, with a choice of fade curve.",
      "បន្ថែម fade-in រលូនដើម និង fade-out នៅចុងនៃឯកសារសំឡេង ជាមួយការជ្រើសរើសខ្សែកោង fade។",
      [num("fade_in", "Fade in (seconds)", 1.0, 0, 60), num("fade_out", "Fade out (seconds)", 1.0, 0, 60), sel("curve", "Fade curve", "tri", [("tri", "Linear"), ("qsin", "Quarter sine (smooth)"), ("hsin", "Half sine"), ("esin", "Exponential sine"), ("log", "Logarithmic"), ("exp", "Exponential")]), sel("to", "Save as", "same", SAME_OPTS)], FILE1, "audio")
def audio_fade_in_out_editor(p, files_in, limits):
    fmt = pick_fmt(p, files_in)
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        fl = fade_filters(info["duration"], p["fade_in"], p["fade_out"], p["curve"])
        if not fl:
            raise err("NO_FADE", "Set a fade-in or a fade-out above 0 seconds.")
        out = encode(tmp, src, fmt, af=",".join(fl))
        return finish(p, tmp, out, files_in, "faded", fmt, limits, {"fadeInSeconds": p["fade_in"], "fadeOutSeconds": p["fade_out"]})


# ------------------------------------------------------------------ 10
_CH = {"mono": ("pan=mono|c0=0.5*c0+0.5*c1", "Stereo mixed down to mono"), "stereo": ("pan=stereo|c0=c0|c1=c0", "Mono copied to left and right"), "swap": ("pan=stereo|c0=c1|c1=c0", "Left and right swapped"), "left": ("pan=mono|c0=c0", "Left channel only"), "right": ("pan=mono|c0=c1", "Right channel only")}


@tool(CAT, "audio-channel-mono-stereo-converter", "convert", "Audio Channel Mono/Stereo Converter", "ឧបករណ៍បំលែងឆានែលសំឡេង Mono/Stereo",
      "Convert stereo to mono or mono to stereo, swap the left and right channels, or extract just the left or right channel.",
      "បំលែង stereo ទៅ mono ឬ mono ទៅ stereo ប្តូរឆានែលឆ្វេង និងស្តាំ ឬស្រង់តែឆានែលឆ្វេង ឬស្តាំ។",
      [sel("mode", "What to do", "mono", [(k, v[1]) for k, v in _CH.items()]), sel("to", "Save as", "same", SAME_OPTS)], FILE1, "audio")
def audio_channel_mono_stereo_converter(p, files_in, limits):
    fmt = pick_fmt(p, files_in)
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        ch = int(info["audio"].get("channels") or 1)
        if p["mode"] in ("swap", "left", "right") and ch < 2:
            raise err("NEEDS_STEREO", "This file is mono, so it has no separate left and right channels. Use 'Mono copied to left and right' instead.")
        if p["mode"] == "mono" and ch < 2:
            raise err("ALREADY_MONO", "The file is already mono.")
        af = ("pan=stereo|c0=c0|c1=c1," if ch > 2 else "") + _CH[p["mode"]][0]
        out = encode(tmp, src, fmt, af=af)
        return finish(p, tmp, out, files_in, p["mode"], fmt, limits, {"inputChannels": ch, "result": _CH[p["mode"]][1]})


# ------------------------------------------------------------------ 11
@tool(CAT, "audio-ringtone-maker", "convert", "Ringtone Maker", "ឧបករណ៍បង្កើតសំឡេងរោទ៍",
      "Cut a clip of up to 40 seconds from a song, add a fade, and save it as an iPhone M4R, MP3 or OGG ringtone.",
      "កាត់ក្លីបរហូតដល់ 40 វិនាទីពីចម្រៀង បន្ថែម fade ហើយរក្សាទុកជាសំឡេងរោទ៍ M4R សម្រាប់ iPhone MP3 ឬ OGG។",
      [text("start", "Start time (e.g. 0:45)", "0:00", "0:45", "0:00"), num("length", "Length (seconds, up to 40)", 30.0, 1, 40), num("fade", "Fade in and out (seconds)", 1.0, 0, 5), sel("to", "Ringtone format", "m4r", [("m4r", "M4R (iPhone)"), ("mp3", "MP3 (Android)"), ("ogg", "OGG (Android)")])], FILE1, "audio")
def audio_ringtone_maker(p, files_in, limits):
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        s = av.parse_ts(p["start"], "Start time")
        if s >= info["duration"] - 0.2:
            raise err("INVALID_RANGE", f"The start is past the end of the file ({av.fmt_ts(info['duration'])}).")
        ln = min(p["length"], 40.0, info["duration"] - s)
        fade = min(p["fade"], ln / 2)
        af = ",".join([f"atrim=start={s:.3f}:end={s + ln:.3f}", "asetpts=PTS-STARTPTS", *fade_filters(ln, fade, fade, "qsin")])
        out = encode(tmp, src, p["to"], kbps=128, af=af)
        return finish(p, tmp, out, files_in, "ringtone", p["to"], limits, {"lengthSeconds": round(ln, 2), "startSeconds": round(s, 2)})


# ------------------------------------------------------------------ 12
_MAGMA = [(0, 0, 4), (79, 18, 123), (182, 54, 121), (251, 136, 97), (252, 253, 191)]


def _lut():
    xs = np.linspace(0, 1, len(_MAGMA))
    t = np.linspace(0, 1, 256)
    return np.stack([np.interp(t, xs, [c[k] for c in _MAGMA]) for k in range(3)], axis=1).astype(np.uint8)


def render_waveform(x: np.ndarray, w: int, h: int, fg, bg):
    from PIL import Image, ImageDraw
    ss = 2
    im = Image.new("RGB", (w * ss, h * ss), bg)
    d = ImageDraw.Draw(im)
    mid = h * ss / 2
    d.line([(0, mid), (w * ss, mid)], fill=tuple(int(c * 0.75 + b * 0.25) for c, b in zip(fg, bg)), width=1)
    n = len(x)
    idx = np.linspace(0, n, w + 1).astype(int)
    peak = 1.0
    for i in range(w):
        seg = x[idx[i]:max(idx[i + 1], idx[i] + 1)]
        if len(seg) == 0:
            continue
        lo, hi = float(seg.min()), float(seg.max())
        y1, y2 = mid - min(hi, peak) / peak * mid * 0.95, mid - max(lo, -peak) / peak * mid * 0.95
        if y2 - y1 < 1:
            y1, y2 = mid - 0.5, mid + 0.5
        d.line([(i * ss + 1, y1), (i * ss + 1, y2)], fill=fg, width=ss)
    return im.resize((w, h), Image.LANCZOS)


def render_spectrogram(x: np.ndarray, sr: int, w: int, h: int):
    from PIL import Image
    nfft = 1024
    if len(x) < nfft:
        x = np.pad(x, (0, nfft - len(x)))
    centers = np.linspace(nfft // 2, len(x) - nfft // 2, w).astype(int)
    win = np.hanning(nfft).astype(np.float32)
    frames = np.stack([x[c - nfft // 2:c + nfft // 2] * win for c in centers])
    mag = np.abs(np.fft.rfft(frames, axis=1)).T
    d = 20 * np.log10(mag + 1e-9)
    top = d.max()
    z = np.clip((d - (top - 80)) / 80, 0, 1)
    rgb = _lut()[(z[::-1] * 255).astype(np.uint8)]
    return Image.fromarray(rgb).resize((w, h), Image.BILINEAR)


@tool(CAT, "audio-waveform-spectrogram-image-generator", "analyze", "Audio Waveform & Spectrogram Image", "ឧបករណ៍បង្កើតរូបភាព Waveform និង Spectrogram",
      "Draw a crisp PNG picture of an audio file as a waveform or a spectrogram (frequency over time).",
      "គូររូបភាព PNG ច្បាស់នៃឯកសារសំឡេងជា waveform ឬ spectrogram (ប្រេកង់តាមពេលវេលា)។",
      [sel("kind", "Picture", "waveform", [("waveform", "Waveform"), ("spectrogram", "Spectrogram")]), num("width", "Width (pixels)", 1200, 300, 3000), num("height", "Height (pixels)", 300, 100, 1200), text("color", "Waveform colour (hex)", "#2563eb", "#2563eb", "#2563eb"), text("background", "Background colour (hex)", "#ffffff", "#ffffff", "#ffffff")], FILE1, "png")
def audio_waveform_spectrogram_image_generator(p, files_in, limits):
    fg, bg = hex6(p["color"], "The waveform colour"), hex6(p["background"], "The background colour")
    spec = p["kind"] == "spectrogram"
    with av.workdir() as tmp:
        (src,) = av.stage(tmp, files_in)
        x, sr = decode_mono(tmp, src, files_in[0][1], 22050 if spec else 8000, 600 if spec else 1800)
        if len(x) < 2:
            raise err("INVALID_MEDIA", "The audio has no samples.")
        im = render_spectrogram(x, sr, p["width"], p["height"]) if spec else render_waveform(x, p["width"], p["height"], fg, bg)
        b = io.BytesIO()
        im.save(b, "PNG", optimize=True)
        return binary(p, b.getvalue(), f"{stem_of(files_in)}-{p['kind']}.png", "image/png", limits, {"seconds": round(len(x) / sr, 2), "sampleRate": sr, "width": p["width"], "height": p["height"], "peak": round(float(np.abs(x).max()), 4)})


# ------------------------------------------------------------------ 13
_TAGS = ("title", "artist", "album", "year", "genre", "comment", "track")


def _clean_tag(v: str, label: str) -> str:
    v = re.sub(r"[\x00-\x1f\x7f]", " ", str(v)).strip()
    if len(v) > 200:
        raise err("TEXT_TOO_LONG", f"{label} is too long (at most 200 characters).")
    return v


@tool(CAT, "audio-metadata-tag-editor", "analyze", "Audio Metadata Tag Editor", "ឧបករណ៍កែសម្រួលព័ត៌មានសំឡេង (Tags)",
      "View the title, artist, album, year, genre and comment tags of an audio file, or edit or clear them without re-encoding the sound.",
      "មើលស្លាកចំណងជើង សិល្បករ អាល់ប៊ុម ឆ្នាំ ប្រភេទ និងមតិយោបល់នៃឯកសារសំឡេង ឬកែ ឬសម្អាតដោយមិនបំលែងសំឡេងឡើងវិញ។",
      [sel("mode", "What to do", "view", [("view", "View tags"), ("edit", "Edit tags")]), text("title", "Title", "", "Song title", ""), text("artist", "Artist", "", "Artist", ""), text("album", "Album", "", "Album", ""), text("year", "Year", "", "2026", ""), text("genre", "Genre", "", "Pop", ""), text("comment", "Comment", "", "A short note", ""), text("track", "Track number", "", "1", ""),
       boolean("clear", "Remove all existing tags first", False)], FILE1, "json|audio")
def audio_metadata_tag_editor(p, files_in, limits):
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        stream_tags = {str(k).lower(): str(v) for k, v in ((info["audio"] or {}).get("tags") or {}).items()}
        tags = {**stream_tags, **info["tags"]}
        if p["mode"] == "view":
            shown = {k: tags[k] for k in sorted(tags)}
            known = {t: tags.get(t) or tags.get("date" if t == "year" else t, "") for t in _TAGS}
            rows = [{"tag": k, "value": v[:200]} for k, v in shown.items()]
            return rep(p, {"answer": f"{len(shown)} tag(s) found" if shown else "No tags found", "tagCount": len(shown), "title": known["title"] or "(none)", "artist": known["artist"] or "(none)", "album": known["album"] or "(none)", "year": known["year"] or "(none)", "genre": known["genre"] or "(none)", "tags": rows}, limits)
        ext = re.sub(r"[^a-z0-9.]", "", av.fc.ext_of(files_in[0][0])) or ".mp3"
        out = f"out{ext}"
        cmd = ["-i", src, "-map", "0", "-c", "copy"]
        if p["clear"]:
            cmd += ["-map_metadata", "-1"]
        else:
            cmd += ["-map_metadata", "0"]
        n = 0
        for t in _TAGS:
            v = _clean_tag(p[t], t.capitalize())
            if v:
                cmd += ["-metadata", f"{'date' if t == 'year' else t}={v}"]
                n += 1
        if n == 0 and not p["clear"]:
            raise err("NOTHING_TO_CHANGE", "Fill in at least one tag, or tick 'Remove all existing tags first'.")
        av.run([*cmd, out], tmp, av.FFMPEG_TIMEOUT)
        data = av.read(tmp, out, limits)
        mime = {"mp3": "audio/mpeg", "wav": "audio/wav", "flac": "audio/flac", "ogg": "audio/ogg", "m4a": "audio/mp4", "opus": "audio/opus", "aac": "audio/aac", "wma": "audio/x-ms-wma"}.get(ext.lstrip("."), "application/octet-stream")
        return binary(p, data, f"{stem_of(files_in)}-tagged{ext}", mime, limits, {"tagsSet": n, "cleared": p["clear"], "bytes": len(data)})


# ------------------------------------------------------------------ 14
def inspect_wav(data: bytes) -> dict:
    a, sr, bits = wav_decode(data)
    mono = a.mean(axis=1)
    peak = float(np.abs(a).max()) if a.size else 0.0
    rms = float(np.sqrt((a ** 2).mean())) if a.size else 0.0
    return {"container": "WAV (RIFF)", "codec": f"pcm_{'s' if bits > 8 else 'u'}{bits}le", "sampleRate": sr, "channels": a.shape[1], "bitsPerSample": bits, "durationSeconds": round(len(a) / sr, 3), "bitrateKbps": round(sr * a.shape[1] * bits / 1000, 1), "peakDbfs": round(db(peak), 2), "rmsDbfs": round(db(rms), 2), "silentSamplePercent": round(float((np.abs(mono) < 1e-4).mean() * 100), 2)}


@tool(CAT, "audio-inspector-ffprobe", "analyze", "Audio Inspector", "ឧបករណ៍ពិនិត្យព័ត៌មានលម្អិតនៃសំឡេង",
      "Read an audio file's codec, bitrate, sample rate, channels, duration and tags, plus loudness (LUFS), loudness range and peak levels.",
      "អានកូដេក bitrate sample rate ឆានែល រយៈពេល និងស្លាកនៃឯកសារសំឡេង ព្រមទាំងកម្រិតខ្លាំង (LUFS) ជួរខ្លាំង និងកម្រិតកំពូល។",
      [boolean("loudness", "Also measure loudness (takes longer on long files)", True)], FILE1, "json")
def audio_inspector_ffprobe(p, files_in, limits):
    name, data = files_in[0]
    if not av.available():
        if xkit.sniff(data) == "wav":
            try:
                d = inspect_wav(data)
            except ValueError:
                raise err("ENGINE_UNAVAILABLE", "This WAV uses a format that needs ffmpeg, which is not available on this server.") from None
            d["answer"] = f"WAV, {d['sampleRate']} Hz, {d['channels']} channel(s), {d['durationSeconds']:.2f} s"
            d["note"] = "Basic read of the WAV header (ffmpeg is not available)."
            return rep(p, d, limits)
        av.need()
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        a = info["audio"]
        d = {"answer": f"{a.get('codec_name', '?')}, {int(float(a.get('sample_rate') or 0))} Hz, {a.get('channels', '?')} channel(s), {info['duration']:.2f} s", "container": info["format_long"] or info["format"], "formatName": info["format"], "codec": a.get("codec_long_name") or a.get("codec_name"), "codecName": a.get("codec_name"),
             "sampleRate": int(float(a.get("sample_rate") or 0)), "channels": int(a.get("channels") or 0), "channelLayout": a.get("channel_layout", ""), "bitsPerSample": int(a.get("bits_per_sample") or a.get("bits_per_raw_sample") or 0) or "n/a", "durationSeconds": round(info["duration"], 3), "duration": av.fmt_ts(info["duration"]),
             "bitrateKbps": round((int(a.get("bit_rate") or 0) or info["bit_rate"]) / 1000, 1), "fileBytes": len(data), "streams": info["stream_count"], "hasCoverArt": "yes" if any((s.get("disposition") or {}).get("attached_pic") for s in info["streams"]) else "no"}
        for k in ("title", "artist", "album", "date", "genre"):
            if info["tags"].get(k):
                d[f"tag_{k}"] = info["tags"][k][:100]
        if p["loudness"]:
            r = av.run(["-nostats", "-i", src, "-map", "0:a:0", "-af", "ebur128=peak=true", "-f", "null", "-"], tmp, av.FFMPEG_TIMEOUT, loglevel="info")
            for key, rx in (("integratedLufs", r"\bI:\s+(-?[\d.]+) LUFS"), ("loudnessRangeLu", r"\bLRA:\s+(-?[\d.]+) LU"), ("truePeakDbfs", r"\bPeak:\s+(-?[\d.]+) dBFS")):
                m = re.findall(rx, r.stderr)
                if m:
                    d[key] = float(m[-1])
        return rep(p, d, limits)


# ================================================================== top-up: tools 15-20
@tool(CAT, "audio-noise-reduction-highpass-filter", "edit", "Audio Noise Reduction & Filter", "ឧបករណ៍កាត់បន្ថយសំឡេងរំខាន និងតម្រងសំឡេង",
      "Clean up hum, rumble and hiss with a high-pass filter, a low-pass filter and an adjustable noise reducer.",
      "សម្អាតសំឡេងរំខាន ដូចជាសំឡេងអេឡិចត្រូនិច និងសំឡេងខ្យល់ ដោយតម្រង high-pass តម្រង low-pass និងការកាត់បន្ថយសំឡេងរំខានដែលកែបាន។",
      [num("highpass", "Cut sounds below (Hz, 0 = off)", 80, 0, 1000), num("lowpass", "Cut sounds above (Hz, 0 = off)", 0, 0, 20000), sel("denoise", "Hiss reduction", "light", [("off", "Off"), ("light", "Light"), ("medium", "Medium"), ("strong", "Strong")]), sel("to", "Save as", "same", SAME_OPTS)], FILE1, "audio")
def audio_noise_reduction_filter(p, files_in, limits):
    fmt = pick_fmt(p, files_in)
    fl = []
    if p["highpass"] > 0:
        fl.append(f"highpass=f={int(p['highpass'])}")
    if p["lowpass"] > 0:
        if 0 < p["highpass"] >= p["lowpass"]:
            raise err("INVALID_RANGE", "The low-pass frequency must be higher than the high-pass frequency.")
        fl.append(f"lowpass=f={int(p['lowpass'])}")
    nr = {"light": 8, "medium": 14, "strong": 22}.get(p["denoise"])
    if nr:
        fl.append(f"afftdn=nr={nr}:nf=-30")
    if not fl:
        raise err("NO_FILTER", "Turn on at least one of the high-pass, low-pass or hiss reduction.")
    with av.workdir() as tmp:
        src, _ = open_one(tmp, files_in)
        out = encode(tmp, src, fmt, af=",".join(fl))
        return finish(p, tmp, out, files_in, "cleaned", fmt, limits, {"filters": fl})


@tool(CAT, "audio-bass-treble-equalizer", "edit", "Audio Bass & Treble Equalizer", "ឧបករណ៍កែសំឡេងបាស និង Treble",
      "Boost or cut the bass, middle and treble of any audio file with simple dB sliders.",
      "បង្កើន ឬបន្ថយបាស កណ្តាល និង treble នៃឯកសារសំឡេងដោយតម្លៃ dB ងាយៗ។",
      [num("bass", "Bass at 100 Hz (dB)", 4.0, -15, 15), num("mid", "Middle at 1 kHz (dB)", 0.0, -15, 15), num("treble", "Treble at 8 kHz (dB)", 2.0, -15, 15), sel("to", "Save as", "same", SAME_OPTS)], FILE1, "audio")
def audio_bass_treble_equalizer(p, files_in, limits):
    fmt = pick_fmt(p, files_in)
    fl = []
    if p["bass"]:
        fl.append(f"bass=g={p['bass']:g}:f=100")
    if p["mid"]:
        fl.append(f"equalizer=f=1000:width_type=o:width=2:g={p['mid']:g}")
    if p["treble"]:
        fl.append(f"treble=g={p['treble']:g}:f=8000")
    if not fl:
        raise err("NO_CHANGE", "Move at least one slider away from 0 dB.")
    peak = max(abs(p["bass"]), abs(p["mid"]), abs(p["treble"]))
    if peak >= 6:
        fl.append("alimiter=limit=0.95")
    with av.workdir() as tmp:
        src, _ = open_one(tmp, files_in)
        out = encode(tmp, src, fmt, af=",".join(fl))
        return finish(p, tmp, out, files_in, "eq", fmt, limits, {"bassDb": p["bass"], "midDb": p["mid"], "trebleDb": p["treble"]})


@tool(CAT, "audio-stereo-panner-balance", "edit", "Audio Stereo Panner & Balance", "ឧបករណ៍កែតុល្យភាពឆ្វេងស្តាំនៃសំឡេង",
      "Move a sound to the left or right speaker. Mono files become stereo with the pan you choose.",
      "ផ្លាស់ទីសំឡេងទៅឆ្វេង ឬស្តាំ។ ឯកសារ mono ក្លាយជា stereo តាមការ pan ដែលអ្នកជ្រើស។",
      [num("pan", "Pan (-100 = full left, 0 = centre, 100 = full right)", -50, -100, 100), sel("to", "Save as", "same", SAME_OPTS)], FILE1, "audio")
def audio_stereo_panner_balance(p, files_in, limits):
    fmt = pick_fmt(p, files_in)
    pan = float(p["pan"]) / 100.0
    lg, rg = min(1.0, 1.0 - pan), min(1.0, 1.0 + pan)
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        mono = int(info["audio"].get("channels") or 2) == 1
        af = f"pan=stereo|c0={lg:.3f}*c0|c1={rg:.3f}*{'c0' if mono else 'c1'}"
        out = encode(tmp, src, fmt, af=af)
        return finish(p, tmp, out, files_in, "panned", fmt, limits, {"pan": p["pan"], "leftGain": round(lg, 3), "rightGain": round(rg, 3)})


@tool(CAT, "audio-vocal-karaoke-reducer", "edit", "Audio Vocal Remover (Karaoke)", "ឧបករណ៍កាត់សំឡេងសំដីចេញ (Karaoke)",
      "Reduce the centre-panned voice in a stereo song to make a karaoke-style track. Works best on older stereo mixes and cannot remove every voice.",
      "កាត់បន្ថយសំឡេងអ្នកចម្រៀងដែលនៅកណ្តាលក្នុងបទ stereo ដើម្បីបង្កើតបទ karaoke។ ដំណើរការល្អជាមួយបទចាស់ ហើយមិនអាចលុបសំឡេងទាំងអស់បានទេ។",
      [sel("bass", "Low notes", "keep", [("keep", "Keep the bass and kick (below 200 Hz)"), ("none", "Remove everything in the centre")]), sel("to", "Save as", "same", SAME_OPTS)], FILE1, "audio")
def audio_vocal_karaoke_reducer(p, files_in, limits):
    fmt = pick_fmt(p, files_in)
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        if int(info["audio"].get("channels") or 0) < 2:
            raise err("NEEDS_STEREO", "This tool needs a stereo file. A mono file has no left and right to compare.")
        cancel = "pan=stereo|c0=c0-c1|c1=c1-c0"
        if p["bass"] == "keep":
            fc = f"[0:a]asplit[a][b];[a]{cancel},highpass=f=200[v];[b]lowpass=f=200,pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1[l];[v][l]amix=inputs=2,volume=2[out]"
        else:
            fc = f"[0:a]{cancel}[out]"
        out = f"out{FMT[fmt][0]}"
        av.run(["-i", src, "-filter_complex", fc, "-map", "[out]", *enc_args(fmt, 192), out], tmp, av.FFMPEG_TIMEOUT)
        return finish(p, tmp, out, files_in, "karaoke", fmt, limits, {"keepBass": p["bass"] == "keep"})


@tool(CAT, "audio-split-into-equal-segments", "edit", "Audio Splitter into Equal Segments", "ឧបករណ៍បំបែកសំឡេងជាផ្នែកស្មើគ្នា",
      "Cut one long audio file into equal parts, by number of parts or by length of each part, and download them as a ZIP.",
      "កាត់ឯកសារសំឡេងវែងមួយជាផ្នែកស្មើគ្នា តាមចំនួនផ្នែក ឬប្រវែងនីមួយៗ ហើយទាញយកជា ZIP។",
      [sel("mode", "Split by", "parts", [("parts", "Number of parts"), ("seconds", "Length of each part (seconds)")]), num("value", "Number of parts, or seconds per part", 3.0, 0.5, 36000), sel("to", "Save as", "same", SAME_OPTS)], FILE1, "zip")
def audio_split_equal_segments(p, files_in, limits):
    fmt = pick_fmt(p, files_in)
    with av.workdir() as tmp:
        src, info = open_one(tmp, files_in)
        dur = info["duration"]
        seg = dur / p["value"] if p["mode"] == "parts" else float(p["value"])
        n = math.ceil(dur / seg - 1e-6)
        if p["mode"] == "parts" and p["value"] != int(p["value"]):
            raise err("INVALID_NUMBER", "The number of parts must be a whole number.")
        if n < 2:
            raise err("NOTHING_TO_SPLIT", f"The file is {dur:.1f} s long, so it makes only one part. Use a shorter part length.")
        if n > 60:
            raise err("TOO_MANY_PARTS", f"This would make {n} files. The limit is 60.")
        members = []
        for i in range(n):
            s = i * seg
            e = min(dur, s + seg)
            o = encode(tmp, src, fmt, af=f"atrim=start={s:.3f}:end={e:.3f},asetpts=PTS-STARTPTS", out_stem=f"seg{i}")
            members.append((f"{stem_of(files_in)}-part{i + 1:02d}{FMT[fmt][0]}", av.read(tmp, o)))
        data = zip_bytes(members)
        return binary(p, data, f"{stem_of(files_in)}-segments.zip", "application/zip", limits, {"parts": n, "partSeconds": round(seg, 2), "bytes": len(data)})


@tool(CAT, "audio-mix-voiceover-background", "edit", "Mix Voiceover with Background Music", "ឧបករណ៍លាយសំឡេងនិយាយជាមួយតន្ត្រីផ្ទៃខាងក្រោយ",
      "Mix a voice recording (first file) with background music (second file). The music can lower itself while you speak and loops to fit the voice.",
      "លាយសំឡេងនិយាយ (ឯកសារទីមួយ) ជាមួយតន្ត្រីផ្ទៃខាងក្រោយ (ឯកសារទីពីរ)។ តន្ត្រីអាចរំលោះពេលអ្នកនិយាយ ហើយវិលតាមប្រវែងសំឡេង។",
      [num("music_volume", "Music volume (% of original)", 25, 1, 100), boolean("duck", "Lower the music while the voice is speaking", True), boolean("loop", "Repeat the music if it is shorter than the voice", True), num("fade_out", "Music fade out at the end (seconds)", 2.0, 0, 30), sel("to", "Save as", "mp3", FMT_OPTS)],
      xkit.files_spec("Voice first, music second", AUDIO_EXTS, 2, 2, AUD_KINDS), "audio")
def audio_mix_voiceover_background(p, files_in, limits):
    fmt = p["to"]
    with av.workdir() as tmp:
        av.need()
        names = av.stage(tmp, files_in)
        vi, mi = (av.check_audio(av.probe(tmp, n)) for n in names)
        vd = vi["duration"]
        vol = p["music_volume"] / 100.0
        fo = p["fade_out"]
        if fo > vd:
            raise err("FADE_TOO_LONG", f"The fade ({fo:g} s) is longer than the voice ({vd:.1f} s).")
        norm = "aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo"
        bg = f"[1:a]{norm},volume={vol:.3f}[bg]"
        fade = f",afade=t=out:st={vd - fo:.3f}:d={fo:.3f}" if fo > 0 else ""
        if p["duck"]:
            fc = f"[0:a]{norm},asplit=2[v1][v2];{bg};[bg][v1]sidechaincompress=threshold=0.04:ratio=8:attack=20:release=400[d];[v2][d]amix=inputs=2:duration=first:dropout_transition=0,volume=2{fade}[out]"
        else:
            fc = f"[0:a]{norm}[v];{bg};[v][bg]amix=inputs=2:duration=first:dropout_transition=0,volume=2{fade}[out]"
        out = f"out{FMT[fmt][0]}"
        pre = ["-i", names[0], *(["-stream_loop", "-1"] if p["loop"] else []), "-i", names[1]]
        av.run([*pre, "-filter_complex", fc, "-map", "[out]", "-t", f"{vd:.3f}", *enc_args(fmt, 192), out], tmp, av.FFMPEG_TIMEOUT)
        data = av.read(tmp, out, limits)
        return binary(p, data, f"voiceover-mix{FMT[fmt][0]}", FMT[fmt][1], limits, {"voiceSeconds": round(vd, 2), "musicSeconds": round(mi["duration"], 2), "musicVolumePercent": p["music_volume"], "ducking": p["duck"], "format": fmt})
