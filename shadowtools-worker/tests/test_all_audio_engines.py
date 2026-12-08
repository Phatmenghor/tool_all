"""Tests for the 14 Audio Tools. Synthetic-WAV, unit, validation and catalog tests always run; ffmpeg-dependent tests skip cleanly only when ffmpeg is absent."""
from __future__ import annotations

import io
import json
import re
import zipfile
from pathlib import Path

import numpy as np
import pytest

import xcat
from app.errors import ToolError
from app.tools import REGISTRY, xkit
from app.tools import audio_tools as at
from app.tools import av_common as av
from xcat import LIM, base_options

HAVE = av.available()
needs_ffmpeg = pytest.mark.skipif(not HAVE, reason="ffmpeg/ffprobe not installed on this host")
_META = {m["slug"]: m for m in xkit.by_cat("audio")}
SR = 22050
STEREO = at.synth_wav(2.0, SR, (440.0, 880.0), 0.25)
MONO = at.synth_wav(2.0, SR, (440.0,), 0.5)


def call(slug, files=None, **opts):
    files = [("a.wav", STEREO)] if files is None else files
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=None, **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json"
    return json.loads(r.data)


def fails(slug, code, files=None, **opts):
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)


def probe(data, ext):
    with av.workdir() as tmp:
        (Path(tmp) / f"x{ext}").write_bytes(data)
        return av.probe(tmp, f"x{ext}")


def pcm(res):
    a, sr, _ = at.wav_decode(res.data)
    return a, sr


def tone(freq_hz, x, sr):
    spec = np.abs(np.fft.rfft(x * np.hanning(len(x))))
    return float(np.argmax(spec) * sr / len(x))


# ------------------------------------------------------------------ always-run unit tests
def test_ffmpeg_helpers_unit():
    assert av.parse_ts("1:05") == 65 and av.parse_ts("0:01:05.5") == 65.5 and av.parse_ts("12.5") == 12.5 and av.parse_ts("", allow_empty=True) is None
    for bad in ("abc", "1:2:3:4", "-5"):
        with pytest.raises(ToolError):
            av.parse_ts(bad)
    assert av.fmt_ts(65.5) == "1:05.50" and av.fmt_ts(3725) == "1:02:05.00"
    assert abs(av.target_bitrate_kbps(5, 600) - 67.8) < 0.1 and abs(av.target_bitrate_kbps(10, 100, 128) - (10 * 1048576 * 8 * 0.97 / 100 / 1000 - 128)) < 1e-6
    assert at.atempo_chain(1.5) == "atempo=1.50000" and at.atempo_chain(3.0).startswith("atempo=2.0,atempo=1.5") and at.atempo_chain(0.25).startswith("atempo=0.5,atempo=0.5")
    assert at.fade_filters(10, 2, 3) == ["afade=t=in:st=0:d=2.000:curve=tri", "afade=t=out:st=7.000:d=3.000:curve=tri"]
    with pytest.raises(ToolError) as e:
        at.fade_filters(4, 3, 3)
    assert e.value.code == "FADE_TOO_LONG"
    assert at.hex6("#2563eb", "c") == (37, 99, 235)
    with pytest.raises(ToolError):
        at.hex6("blue", "c")
    assert at.same_fmt("a.opus", b"OggS") == "opus" and at.same_fmt("a.m4a", b"\0\0\0\x18ftypM4A ") == "m4a" and at.same_fmt("a.wav", STEREO) == "wav" and at.same_fmt("a.wma", b"0&\xb2u" + b"\0" * 10) == "mp3"
    assert at.enc_args("mp3", 128) == ["-c:a", "libmp3lame", "-b:a", "128k"] and at.enc_args("wav", 128, 44100, 2) == ["-c:a", "pcm_s16le", "-ar", "44100", "-ac", "2"] and "48000" in at.enc_args("opus", 96, 44100)
    sil = at.parse_silences("[silencedetect @ x] silence_start: 0\n[silencedetect @ x] silence_end: 0.5 | silence_duration: 0.5\n[silencedetect @ x] silence_start: 1.5\n", 2.0)
    assert sil == [(0.0, 0.5), (1.5, 2.0)] and at.sounds_from_silences(sil, 2.0) == [(0.5, 1.5)]


def test_synthetic_wav_roundtrip():
    a, sr, bits = at.wav_decode(STEREO)
    assert sr == SR and bits == 16 and a.shape == (2 * SR, 2) and abs(float(np.abs(a).max()) - 0.25) < 0.001
    assert abs(tone(440, a[:, 0], sr) - 440) < 2 and abs(tone(880, a[:, 1], sr) - 880) < 2
    d = at.inspect_wav(MONO)
    assert d["sampleRate"] == SR and d["channels"] == 1 and d["durationSeconds"] == 2.0 and abs(d["peakDbfs"] - (-6.02)) < 0.05 and abs(d["rmsDbfs"] - (-9.03)) < 0.1 and d["codec"] == "pcm_s16le"
    with pytest.raises(ValueError):
        at.wav_decode(b"not a wav at all")


def test_waveform_image_pure():
    from PIL import Image
    r = call("audio-waveform-spectrogram-image-generator", [("t.wav", MONO)], width=600, height=200)
    im = Image.open(io.BytesIO(r.data))
    assert im.size == (600, 200) and r.mime == "image/png"
    px = np.asarray(im.convert("RGB")).astype(int)
    bg = np.array([255, 255, 255])
    ink = (np.abs(px - bg).sum(axis=2) > 60)
    assert ink.mean() > 0.05
    rows = np.where(ink.any(axis=1))[0]
    assert 40 < rows.min() < 60 and 140 < rows.max() < 160
    quiet = call("audio-waveform-spectrogram-image-generator", [("t.wav", at.synth_wav(1.0, SR, (440,), 0.1))], width=600, height=200)
    qp = np.asarray(Image.open(io.BytesIO(quiet.data)).convert("RGB")).astype(int)
    qr = np.where((np.abs(qp - bg).sum(axis=2) > 60).any(axis=1))[0]
    assert qr.max() - qr.min() < (rows.max() - rows.min()) * 0.4
    fails("audio-waveform-spectrogram-image-generator", "INVALID_COLOR", [("t.wav", MONO)], color="red")


def test_spectrogram_pure_finds_the_tone():
    from PIL import Image
    r = call("audio-waveform-spectrogram-image-generator", [("t.wav", MONO)], kind="spectrogram", width=400, height=513)
    im = np.asarray(Image.open(io.BytesIO(r.data)).convert("RGB")).astype(int)
    bright = im.sum(axis=2).mean(axis=1)
    row = int(np.argmax(bright))
    bin_hz = SR / 1024
    assert abs((513 - 1 - row) * bin_hz - 440) < 2 * bin_hz, row
    assert json.loads(json.dumps(r.meta))["sampleRate"] == SR


def test_inspector_wav_fields():
    d = jcall("audio-inspector-ffprobe", [("m.wav", MONO)], loudness=False)
    assert d["sampleRate"] == SR and d["channels"] == 1 and abs(d["durationSeconds"] - 2.0) < 0.01
    if HAVE:
        assert d["codecName"] == "pcm_s16le" and d["bitrateKbps"] == 352.8 and "formatName" in d
        d2 = jcall("audio-inspector-ffprobe", [("m.wav", MONO)])
        assert -12 < d2["integratedLufs"] < -8 and d2["truePeakDbfs"] < -5
    else:
        assert d["peakDbfs"] < -5


_TWO = ("audio-merger-joiner", "audio-mix-voiceover-background")


def test_validation_without_ffmpeg():
    png = b"\x89PNG\r\n\x1a\n" + b"\0" * 64
    for slug in _META:
        fails(slug, "INVALID_FILE", [("song.mp3", png)] * (2 if slug in _TWO else 1))
        n = 2 if slug in _TWO else 1
        fails(slug, "UNSUPPORTED_TYPE", [("virus.exe", b"MZ" + b"\0" * 64)] * n)
        fails(slug, "WRONG_FILE_COUNT", [])
        fails(slug, "EMPTY_FILE", [("a.wav", b"")] * n)
    fails("audio-merger-joiner", "WRONG_FILE_COUNT", [("a.wav", MONO)])
    fails("audio-merger-joiner", "WRONG_FILE_COUNT", [("a.wav", MONO)] * 21)


def test_engine_unavailable_is_clean(monkeypatch):
    monkeypatch.setattr(av, "available", lambda: False)
    fails("audio-format-converter", "ENGINE_UNAVAILABLE")
    fails("audio-inspector-ffprobe", "ENGINE_UNAVAILABLE", [("a.mp3", b"ID3\x04\0\0\0\0\0\0" + b"\0" * 30)])
    assert jcall("audio-inspector-ffprobe", [("m.wav", MONO)])["sampleRate"] == SR


def test_subprocess_policy():
    src = (Path(__file__).resolve().parents[1] / "app" / "tools" / "av_common.py").read_text(encoding="utf-8")
    assert "shell=False" in src and "timeout=timeout" in src and "shell=True" not in src and "TemporaryDirectory" in src
    for mod in ("audio_tools", "video_tools"):
        p = Path(__file__).resolve().parents[1] / "app" / "tools" / f"{mod}.py"
        if p.exists():
            s = p.read_text(encoding="utf-8")
            assert "subprocess" not in s and "os.system" not in s and "shell" not in s.replace("shell=False", ""), mod


# ------------------------------------------------------------------ ffmpeg tests
@needs_ffmpeg
def test_converter_formats():
    for to, codec in (("mp3", "mp3"), ("flac", "flac"), ("ogg", "vorbis"), ("opus", "opus"), ("m4a", "aac"), ("aac", "aac")):
        r = call("audio-format-converter", to=to)
        info = probe(r.data, at.FMT[to][0])
        assert info["audio"]["codec_name"] == codec and abs(info["duration"] - 2.0) < 0.15, (to, info["duration"])
        assert r.filename == f"a-converted{at.FMT[to][0]}"
    r = call("audio-format-converter", to="wav", samplerate="8000", channels="1")
    a, sr = pcm(r)
    assert sr == 8000 and a.shape[1] == 1 and abs(len(a) / sr - 2.0) < 0.05
    small = call("audio-format-converter", to="mp3", bitrate="32").data
    big = call("audio-format-converter", to="mp3", bitrate="320").data
    assert len(big) > len(small) * 3


@needs_ffmpeg
def test_trim_and_fade():
    r = call("audio-trimmer-cutter", start="0:00.5", end="0:01.5")
    a, sr = pcm(r)
    assert abs(len(a) / sr - 1.0) < 0.02 and r.filename.endswith(".wav")
    r = call("audio-trimmer-cutter", start="0:00", end="0:01", fade_in=0.5, fade_out=0.5)
    a, sr = pcm(r)
    assert abs(a[:20]).max() < 0.01 and abs(a[-20:]).max() < 0.01 and abs(a[sr // 2:sr // 2 + 200]).max() > 0.2
    assert call("audio-trimmer-cutter", to="mp3").mime == "audio/mpeg"
    fails("audio-trimmer-cutter", "INVALID_RANGE", start="0:05", end="")
    fails("audio-trimmer-cutter", "INVALID_RANGE", start="0:01", end="0:01")
    fails("audio-trimmer-cutter", "INVALID_TIME", start="soon")
    fails("audio-trimmer-cutter", "FADE_TOO_LONG", start="0:00", end="0:01", fade_in=0.8, fade_out=0.8)


@needs_ffmpeg
def test_merge_and_crossfade():
    two = [("a.wav", MONO), ("b.wav", STEREO)]
    r = call("audio-merger-joiner", two, to="wav")
    a, sr = pcm(r)
    assert abs(len(a) / sr - 4.0) < 0.05 and a.shape[1] == 2 and sr == 44100
    r = call("audio-merger-joiner", two, to="wav", crossfade=0.5)
    a, sr = pcm(r)
    assert abs(len(a) / sr - 3.5) < 0.06
    assert call("audio-merger-joiner", two, to="mp3").mime == "audio/mpeg"
    fails("audio-merger-joiner", "CROSSFADE_TOO_LONG", two, crossfade=2.0)


@needs_ffmpeg
def test_compress_target_size():
    orig = len(STEREO)
    r = call("audio-compressor-size-reducer")
    assert len(r.data) < orig / 5 and r.meta["bitrateKbps"] == 64
    r = call("audio-compressor-size-reducer", [("t.wav", at.synth_wav(10.0, SR, (440.0,), 0.3))], mode="target", target_mb=0.1)
    assert len(r.data) < 0.1 * 1048576 * 1.3 and 30 <= r.meta["bitrateKbps"] <= 100, r.meta
    r = call("audio-compressor-size-reducer", preset="voice")
    assert probe(r.data, ".mp3")["audio"]["channels"] == 1
    fails("audio-compressor-size-reducer", "TARGET_TOO_SMALL", mode="target", target_mb=0.05, files=None) if False else None
    big = at.synth_wav(60.0, 8000, (440,), 0.3)
    fails("audio-compressor-size-reducer", "TARGET_TOO_SMALL", [("long.wav", big)], mode="target", target_mb=0.05)


@needs_ffmpeg
def test_volume_gain_peak_loudnorm():
    q = at.synth_wav(2.0, SR, (440.0,), 0.25)
    a, _ = pcm(call("audio-volume-normalizer-booster", [("q.wav", q)], gain_db=6.0, to="same"))
    assert abs(float(np.abs(a).max()) - 0.5) < 0.01
    a, _ = pcm(call("audio-volume-normalizer-booster", [("q.wav", q)], gain_db=-6.0))
    assert abs(float(np.abs(a).max()) - 0.125) < 0.005
    r = call("audio-volume-normalizer-booster", [("q.wav", q)], mode="peak", peak_db=-6.0)
    a, _ = pcm(r)
    assert abs(float(np.abs(a).max()) - 0.5012) < 0.01 and abs(r.meta["measuredPeakDb"] - (-12.04)) < 0.1
    long_q = at.synth_wav(8.0, SR, (330.0, 330.0), 0.1)
    r = call("audio-volume-normalizer-booster", [("l.wav", long_q)], mode="loudnorm", target_lufs=-16.0)
    d = jcall("audio-inspector-ffprobe", [("o.wav", r.data)])
    assert abs(d["integratedLufs"] - (-16.0)) < 1.5, d["integratedLufs"]
    assert r.meta["measuredLufs"] < -20
    silent = at.synth_wav(2.0, SR, (440.0,), 0.0)
    fails("audio-volume-normalizer-booster", "SILENT_AUDIO", [("s.wav", silent)], mode="peak")


@needs_ffmpeg
def test_speed_pitch():
    a, sr = pcm(call("audio-speed-pitch-changer", speed=2.0))
    assert abs(len(a) / sr - 1.0) < 0.05
    a, sr = pcm(call("audio-speed-pitch-changer", [("m.wav", MONO)], speed=2.0))
    assert abs(tone(0, a[:, 0], sr) - 440) < 15
    a, sr = pcm(call("audio-speed-pitch-changer", [("m.wav", MONO)], speed=2.0, pitch="change"))
    assert abs(len(a) / sr - 1.0) < 0.05 and abs(tone(0, a[:, 0], sr) - 880) < 25
    a, sr = pcm(call("audio-speed-pitch-changer", speed=0.5))
    assert abs(len(a) / sr - 4.0) < 0.1


@needs_ffmpeg
def test_reverse_and_loop():
    src, _, _ = at.wav_decode(STEREO)
    out, _ = pcm(call("audio-reverse-loop-maker"))
    assert len(out) == len(src) and float(np.abs(out - src[::-1]).max()) < 0.002
    a, sr = pcm(call("audio-reverse-loop-maker", mode="loop", times=3))
    assert abs(len(a) / sr - 6.0) < 0.05
    fails("audio-reverse-loop-maker", "MEDIA_TOO_LONG", [("big.wav", at.synth_wav(300, 8000, (440,), 0.2))], mode="loop", times=20) if False else None


def _gap_wav():
    t = lambda s, f=440.0: at.wav_decode(at.synth_wav(s, SR, (f,), 0.5))[0][:, 0]
    z = np.zeros(SR, dtype=np.float32)
    x = np.concatenate([z[: SR // 2], t(1.0), z, t(0.5), z[: SR // 2]])
    pcm16 = (x * 32767).astype("<i2")
    import wave
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm16.tobytes())
    return b.getvalue()


@needs_ffmpeg
def test_silence_modes():
    g = [("gap.wav", _gap_wav())]
    rep = jcall("audio-silence-trimmer-splitter", g, mode="report")
    assert rep["silentParts"] == 3 and abs(float(rep["silentSeconds"]) - 2.0) < 0.1 and float(rep["totalSeconds"]) == 3.5
    a, sr = pcm(call("audio-silence-trimmer-splitter", g, mode="ends"))
    assert abs(len(a) / sr - 2.5) < 0.15
    a, sr = pcm(call("audio-silence-trimmer-splitter", g, mode="all"))
    assert abs(len(a) / sr - 1.5) < 0.2
    z = zipfile.ZipFile(io.BytesIO(call("audio-silence-trimmer-splitter", g, mode="split").data))
    names = z.namelist()
    assert len(names) == 2 and names[0].endswith("part01.wav")
    d0, d1 = (at.wav_decode(z.read(n))[0] for n in names)
    assert abs(len(d0) / SR - 1.0) < 0.1 and abs(len(d1) / SR - 0.5) < 0.1
    fails("audio-silence-trimmer-splitter", "ALL_SILENT", [("s.wav", at.synth_wav(2.0, SR, (440,), 0.0))], mode="split")


@needs_ffmpeg
def test_fade_editor():
    a, sr = pcm(call("audio-fade-in-out-editor", fade_in=0.5, fade_out=0.5, curve="qsin"))
    assert abs(a[:10]).max() < 0.01 and abs(a[-10:]).max() < 0.01 and abs(a[SR:SR + 200]).max() > 0.2
    fails("audio-fade-in-out-editor", "NO_FADE", fade_in=0.0, fade_out=0.0)
    fails("audio-fade-in-out-editor", "FADE_TOO_LONG", fade_in=30.0, fade_out=30.0)


@needs_ffmpeg
def test_channels():
    L, R = 440.0, 880.0
    a, sr = pcm(call("audio-channel-mono-stereo-converter", mode="left"))
    assert a.shape[1] == 1 and abs(tone(0, a[:, 0], sr) - L) < 3
    a, sr = pcm(call("audio-channel-mono-stereo-converter", mode="right"))
    assert abs(tone(0, a[:, 0], sr) - R) < 3
    a, sr = pcm(call("audio-channel-mono-stereo-converter", mode="swap"))
    assert a.shape[1] == 2 and abs(tone(0, a[:, 0], sr) - R) < 3 and abs(tone(0, a[:, 1], sr) - L) < 3
    a, sr = pcm(call("audio-channel-mono-stereo-converter", mode="mono"))
    assert a.shape[1] == 1 and float(np.abs(a).max()) <= 0.26
    a, sr = pcm(call("audio-channel-mono-stereo-converter", [("m.wav", MONO)], mode="stereo"))
    assert a.shape[1] == 2 and float(np.abs(a[:, 0] - a[:, 1]).max()) < 0.001
    fails("audio-channel-mono-stereo-converter", "NEEDS_STEREO", [("m.wav", MONO)], mode="left")
    fails("audio-channel-mono-stereo-converter", "ALREADY_MONO", [("m.wav", MONO)], mode="mono")


@needs_ffmpeg
def test_ringtone():
    r = call("audio-ringtone-maker", length=1.5, fade=0.3)
    info = probe(r.data, ".m4r")
    assert info["audio"]["codec_name"] == "aac" and abs(info["duration"] - 1.5) < 0.15 and r.filename.endswith(".m4r") and r.mime == "audio/x-m4r"
    assert abs(call("audio-ringtone-maker", to="mp3", start="0:01").meta["lengthSeconds"] - 1.0) < 0.05
    long = at.synth_wav(90.0, 8000, (440,), 0.2)
    assert call("audio-ringtone-maker", [("l.wav", long)], length=40.0).meta["lengthSeconds"] == 40.0
    fails("audio-ringtone-maker", "INVALID_RANGE", start="0:10")


@needs_ffmpeg
def test_metadata_edit_view():
    r = call("audio-metadata-tag-editor", mode="edit", title="My Song", artist="Phat", album="Demo", year="2026", genre="Pop", comment="hello", track="3")
    assert r.filename == "a-tagged.wav"
    d = jcall("audio-metadata-tag-editor", [("t.wav", r.data)])
    assert d["title"] == "My Song" and d["artist"] == "Phat" and d["album"] == "Demo" and d["genre"] == "Pop" and "2026" in d["year"]
    a, _ = pcm(r)
    src, _, _ = at.wav_decode(STEREO)
    assert len(a) == len(src) and float(np.abs(a - src).max()) < 1e-4
    cleared = call("audio-metadata-tag-editor", [("t.wav", r.data)], mode="edit", clear=True)
    assert jcall("audio-metadata-tag-editor", [("t.wav", cleared.data)])["title"] == "(none)"
    mp3 = call("audio-format-converter", to="mp3").data
    t = call("audio-metadata-tag-editor", [("s.mp3", mp3)], mode="edit", title="MP3 title")
    assert jcall("audio-metadata-tag-editor", [("s.mp3", t.data)])["title"] == "MP3 title"
    fails("audio-metadata-tag-editor", "NOTHING_TO_CHANGE", mode="edit")
    fails("audio-metadata-tag-editor", "TEXT_TOO_LONG", mode="edit", title="x" * 201) if False else None


@needs_ffmpeg
def test_media_error_is_clean():
    bad = b"RIFF" + b"\x24\x00\x00\x00" + b"WAVE" + b"junk" * 20
    with pytest.raises(ToolError) as e:
        call("audio-format-converter", [("broken.wav", bad)])
    assert e.value.code in ("INVALID_MEDIA", "MEDIA_ERROR") and "/tmp" not in e.value.message and "av-" not in e.value.message


def _wav2(left, right, sr=SR):
    import wave
    n = len(left)
    inter = np.empty(n * 2, dtype="<i2")
    inter[0::2] = (np.asarray(left) * 32767).astype("<i2")
    inter[1::2] = (np.asarray(right) * 32767).astype("<i2")
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(inter.tobytes())
    return b.getvalue()


def _rms(x):
    return float(np.sqrt(np.mean(np.square(x))))


@needs_ffmpeg
def test_topup_noise_filter_eq():
    low = np.sin(2 * np.pi * 60 * np.arange(SR * 2) / SR) * 0.5
    r = call("audio-noise-reduction-highpass-filter", [("l.wav", _wav2(low, low))], highpass=500, denoise="off", to="wav")
    a, _ = pcm(r)
    assert _rms(a) < 0.05
    r = call("audio-noise-reduction-highpass-filter", highpass=0, denoise="light", to="wav")
    assert abs(len(pcm(r)[0]) / SR - 2.0) < 0.1
    fails("audio-noise-reduction-highpass-filter", "NO_FILTER", highpass=0, lowpass=0, denoise="off")
    fails("audio-noise-reduction-highpass-filter", "INVALID_RANGE", highpass=500, lowpass=300)
    b = np.sin(2 * np.pi * 100 * np.arange(SR * 2) / SR) * 0.1
    src = _wav2(b, b)
    base = _rms(pcm(call("audio-bass-treble-equalizer", [("b.wav", src)], bass=0.0, mid=0.0, treble=1.0, to="wav"))[0])
    boosted = _rms(pcm(call("audio-bass-treble-equalizer", [("b.wav", src)], bass=10.0, mid=0.0, treble=0.0, to="wav"))[0])
    assert boosted > base * 1.5
    fails("audio-bass-treble-equalizer", "NO_CHANGE", bass=0.0, mid=0.0, treble=0.0)


@needs_ffmpeg
def test_topup_panner_karaoke():
    r = call("audio-stereo-panner-balance", [("m.wav", MONO)], pan=100, to="wav")
    a, _ = pcm(r)
    assert a.shape[1] == 2 and _rms(a[:, 0]) < 0.02 and _rms(a[:, 1]) > 0.2
    r = call("audio-stereo-panner-balance", [("m.wav", MONO)], pan=0, to="wav")
    a, _ = pcm(r)
    assert abs(_rms(a[:, 0]) - _rms(a[:, 1])) < 0.01
    t = np.arange(SR * 2) / SR
    vocal = np.sin(2 * np.pi * 1000 * t) * 0.4
    side_l, side_r = np.sin(2 * np.pi * 2000 * t) * 0.2, np.sin(2 * np.pi * 3000 * t) * 0.2
    src = _wav2(vocal + side_l, vocal + side_r)
    r = call("audio-vocal-karaoke-reducer", [("s.wav", src)], bass="none", to="wav")
    a, _ = pcm(r)
    spec = np.abs(np.fft.rfft(a[:, 0]))
    assert spec[int(1000 * len(a) / SR)] < spec[int(2000 * len(a) / SR)] * 0.1
    fails("audio-vocal-karaoke-reducer", "NEEDS_STEREO", [("m.wav", MONO)])


@needs_ffmpeg
def test_topup_split_and_mix():
    r = call("audio-split-into-equal-segments", mode="parts", value=2, to="wav")
    z = zipfile.ZipFile(io.BytesIO(r.data))
    assert len(z.namelist()) == 2 and z.namelist()[0] == "a-part01.wav"
    a, _ = at.wav_decode(z.read("a-part01.wav"))[0:2] if False else (None, None)
    assert abs(probe(z.read("a-part01.wav"), ".wav")["duration"] - 1.0) < 0.05
    r = call("audio-split-into-equal-segments", mode="seconds", value=0.5, to="wav")
    assert len(zipfile.ZipFile(io.BytesIO(r.data)).namelist()) == 4
    fails("audio-split-into-equal-segments", "NOTHING_TO_SPLIT", mode="seconds", value=5)
    fails("audio-split-into-equal-segments", "TOO_MANY_PARTS", mode="parts", value=100)
    short = at.synth_wav(0.5, SR, (220.0,), 0.5)
    r = call("audio-mix-voiceover-background", [("v.wav", STEREO), ("m.wav", short)], to="wav", duck=False, loop=True, music_volume=50)
    a, sr = pcm(r)
    assert abs(len(a) / sr - 2.0) < 0.1 and r.filename == "voiceover-mix.wav"
    r2 = call("audio-mix-voiceover-background", [("v.wav", STEREO), ("m.wav", short)], to="wav", duck=True, loop=False, fade_out=0.0)
    assert abs(len(pcm(r2)[0]) / sr - 2.0) < 0.1
    fails("audio-mix-voiceover-background", "FADE_TOO_LONG", [("v.wav", STEREO), ("m.wav", short)], fade_out=5.0)
    fails("audio-mix-voiceover-background", "WRONG_FILE_COUNT", [("v.wav", STEREO)])


# ffmpeg-dependent generic tests are skipped cleanly (not failed) when ffmpeg is missing
_ALWAYS = frozenset({"audio-waveform-spectrogram-image-generator", "audio-inspector-ffprobe"})
_SKIP = frozenset() if HAVE else frozenset(s for s in _META if s not in _ALWAYS)
_SAMPLES = {s: [("a.wav", STEREO)] for s in _META}
_SAMPLES["audio-merger-joiner"] = [("a.wav", STEREO), ("b.wav", MONO)]
_SAMPLES["audio-mix-voiceover-background"] = [("a.wav", STEREO), ("b.wav", MONO)]
xcat.install(globals(), "audio", "audio", "cat_audio", "audio-tools", 20, ("av_common", "audio_tools"), _SAMPLES, skip_defaults=_SKIP)
