"""Tests for the 10 kept Video Tools. Unit, validation and catalog tests always run; tests that need ffmpeg skip cleanly only when ffmpeg is absent.
Test videos are generated on the fly with ffmpeg's lavfi sources, so no binary fixtures are stored."""
from __future__ import annotations

import io
import json
import subprocess
import zipfile
from functools import lru_cache
from pathlib import Path

import numpy as np
import pytest

import xcat
from app.errors import ToolError
from app.tools import REGISTRY, xkit
from app.tools import audio_tools as at
from app.tools import av_common as av
from app.tools import video_tools as vt
from xcat import LIM, base_options

HAVE = av.available()
needs_ffmpeg = pytest.mark.skipif(not HAVE, reason="ffmpeg/ffprobe not installed on this host")
_META = {m["slug"]: m for m in xkit.by_cat("video")}


@lru_cache(maxsize=None)
def make_video(seconds=2.0, size="320x240", fps=15, audio=True, ext=".mp4", meta=False, freq=440) -> bytes:
    import os
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, f"v{ext}")
        cmd = [av.ffmpeg_bin(), "-v", "error", "-f", "lavfi", "-i", f"testsrc=duration={seconds}:size={size}:rate={fps}"]
        if audio:
            cmd += ["-f", "lavfi", "-i", f"sine=frequency={freq}:duration={seconds}"]
        cmd += ["-c:v", "libx264" if ext != ".webm" else "libvpx-vp9", "-pix_fmt", "yuv420p"] + (["-c:a", "aac" if ext != ".webm" else "libopus"] if audio else ["-an"])
        if meta:
            cmd += ["-metadata", "title=Secret Holiday", "-metadata", "location=+11.5564+104.9282/", "-metadata", "comment=private note"]
        cmd += ["-shortest", out]
        subprocess.run(cmd, check=True, timeout=60)
        return Path(out).read_bytes()


def call(slug, files=None, **opts):
    files = [("clip.mp4", make_video())] if files is None else files
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=None, **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json"
    return json.loads(r.data)


def fails(slug, code, files=None, **opts):
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)


def probe(data, ext=".mp4"):
    with av.workdir() as tmp:
        (Path(tmp) / f"x{ext}").write_bytes(data)
        return av.probe(tmp, f"x{ext}")


def frame(data, t=0.5, ext=".mp4"):
    """Decode one frame as an RGB numpy array using ffmpeg."""
    from PIL import Image
    with av.workdir() as tmp:
        (Path(tmp) / f"x{ext}").write_bytes(data)
        av.run(["-ss", str(t), "-i", f"x{ext}", "-frames:v", "1", "f.png"], tmp, 30)
        return np.asarray(Image.open(Path(tmp) / "f.png").convert("RGB")).astype(int)


# ------------------------------------------------------------------ always-run unit tests
def test_container_helpers():
    assert vt.same_container("a.MOV", b"") == "mov" and vt.same_container("a.m4v", b"") == "mp4" and vt.same_container("a.webm", b"") == "webm"
    assert vt.same_container("noext", b"RIFF\0\0\0\0AVI " + b"\0" * 8) == "avi" and vt.same_container("noext", b"\x1aE\xdf\xa3" + b"\0" * 8) == "mkv" and vt.same_container("x.bin", b"\0" * 16) == "mp4"
    assert vt.even(405) == 404 and vt.even(1) == 2 and vt.even(719.9) == 720
    assert vt.venc("mp4", 24)[:2] == ["-c:v", "libx264"] and "libvpx-vp9" in vt.venc("webm", 24) and vt.venc("webm", 24)[vt.venc("webm", 24).index("-crf") + 1] == "28"
    assert vt.aenc("webm")[1] == "libopus" and vt.aenc("avi")[1] == "libmp3lame" and vt.aenc("mp4")[1] == "aac" and vt.tail("mp4") == ["-movflags", "+faststart"] and vt.tail("mkv") == []


def test_resize_plan_maths():
    f, w, h = vt.plan_resize(1920, 1080, "9:16", "crop", 1280)
    assert f.startswith("crop=608:1080,") and (w, h) == (720, 1280)
    f, w, h = vt.plan_resize(1080, 1920, "16:9", "crop", 0)
    assert f.startswith("crop=1080:608") and (w, h) == (1080, 608)
    f, w, h = vt.plan_resize(1920, 1080, "1:1", "pad", 720)
    assert (w, h) == (720, 720) and "pad=720:720:" in f and "@BG@" in f
    f, w, h = vt.plan_resize(640, 480, "original", "crop", 240)
    assert (w, h) == (320, 240) and f == "scale=320:240"
    assert vt.plan_resize(640, 480, "4:5", "stretch", 400)[1:] == (320, 400)


def test_validation_without_ffmpeg():
    png = b"\x89PNG\r\n\x1a\n" + b"\0" * 64
    for slug in _META:
        n = 2 if slug == "video-merger-concatenator" else 1
        fails(slug, "INVALID_FILE", [("movie.mp4", png)] * n)
        fails(slug, "UNSUPPORTED_TYPE", [("virus.exe", b"MZ" + b"\0" * 64)] * n)
        fails(slug, "WRONG_FILE_COUNT", [])
        fails(slug, "EMPTY_FILE", [("a.mp4", b"")] * n)
    fails("video-merger-concatenator", "WRONG_FILE_COUNT", [("a.mp4", b"\0\0\0\x18ftypisom" + b"\0" * 40)])
    fails("video-merger-concatenator", "WRONG_FILE_COUNT", [("a.mp4", b"\0\0\0\x18ftypisom" + b"\0" * 40)] * 11)


_DUMMY_MP4 = b"\0\0\0\x18ftypisom" + b"\0" * 40


def test_option_validation():
    f = [("a.mp4", _DUMMY_MP4)]
    fails("video-speed-changer", "INVALID_RANGE", f, speed=5.0)
    fails("video-speed-changer", "INVALID_RANGE", f, speed=0.1)
    fails("video-to-gif-converter", "INVALID_RANGE", f, duration=60)
    fails("video-format-converter", "INVALID_OPTION", f, to="exe")
    fails("video-compressor-target-size", "INVALID_RANGE", f, target_mb=0.0)


def test_engine_unavailable_is_clean(monkeypatch):
    monkeypatch.setattr(av, "available", lambda: False)
    for slug in _META:
        n = 2 if slug == "video-merger-concatenator" else 1
        mp4 = b"\0\0\0\x18ftypisom\0\0\0\0isom" + b"\0" * 64
        fails(slug, "ENGINE_UNAVAILABLE", [("a.mp4", mp4)] * n)


def test_subprocess_policy():
    base = Path(__file__).resolve().parents[1] / "app" / "tools"
    src = (base / "av_common.py").read_text(encoding="utf-8")
    assert "shell=False" in src and "shell=True" not in src and "timeout=timeout" in src and "TemporaryDirectory" in src
    s = (base / "video_tools.py").read_text(encoding="utf-8")
    assert "subprocess" not in s and "os.system" not in s and "shell=True" not in s and "drawtext" not in s.replace("drawtext (and", "")
    assert av.VIDEO_TIMEOUT == 180 and av.MAX_W == 4096 and av.MAX_FPS == 120


# ------------------------------------------------------------------ ffmpeg tests
@needs_ffmpeg
def test_make_video_fixture():
    i = probe(make_video())
    assert i["video"]["width"] == 320 and i["video"]["height"] == 240 and abs(i["duration"] - 2.0) < 0.2 and i["audio"]["codec_name"] == "aac"


@needs_ffmpeg
def test_converter_containers():
    for to, vcodec, acodec in (("mp4", "h264", "aac"), ("webm", "vp9", "opus"), ("mkv", "h264", "aac"), ("mov", "h264", "aac"), ("avi", "h264", "mp3")):
        r = call("video-format-converter", to=to)
        i = probe(r.data, f".{to}")
        assert i["video"]["codec_name"] == vcodec and i["audio"]["codec_name"] == acodec and abs(i["duration"] - 2.0) < 0.3, (to, i["video"]["codec_name"])
        assert r.filename == f"clip-converted.{to}"
    r = call("video-format-converter", [("big.mp4", make_video(1.0, "640x480", 10))], to="mp4", height="240")
    i = probe(r.data)
    assert i["video"]["height"] == 240 and i["video"]["width"] == 320
    sm, bg = call("video-format-converter", quality="low").data, call("video-format-converter", quality="high").data
    assert len(bg) > len(sm)
    silent = call("video-format-converter", [("s.mp4", make_video(audio=False))])
    assert probe(silent.data)["audio"] is None


@needs_ffmpeg
def test_compressor_modes():
    big = make_video(6.0, "640x480", 24)
    r = call("video-compressor-target-size", [("big.mp4", big)], mode="target", preset="custom", target_mb=0.2)
    assert len(r.data) < 0.2 * 1048576 * 1.25 and r.meta["targetMegabytes"] == 0.2 and r.meta["videoKbps"] > 40, r.meta
    i = probe(r.data)
    assert abs(i["duration"] - 6.0) < 0.4
    q = call("video-compressor-target-size", [("big.mp4", big)], mode="quality", quality="low")
    assert probe(q.data)["video"]["codec_name"] == "h264" and q.meta["mode"] == "quality"
    d = call("video-compressor-target-size", [("big.mp4", big)], mode="target", preset="discord")
    assert d.meta["targetMegabytes"] == 10.0
    long = make_video(40.0, "160x120", 5, audio=False)
    fails("video-compressor-target-size", "TARGET_TOO_SMALL", [("long.mp4", long)], mode="target", preset="custom", target_mb=0.1)


@needs_ffmpeg
def test_trimmer():
    src = [("clip.mp4", make_video(4.0))]
    r = call("video-trimmer-cutter", src, start="0:01", end="0:03", mode="accurate")
    assert abs(probe(r.data)["duration"] - 2.0) < 0.25 and r.meta["lengthSeconds"] == 2.0
    r = call("video-trimmer-cutter", src, start="0", end="0:02", mode="fast")
    assert 1.5 < probe(r.data)["duration"] < 3.2
    r = call("video-trimmer-cutter", src, start="0:03", end="", mode="accurate")
    assert abs(probe(r.data)["duration"] - 1.0) < 0.25
    fails("video-trimmer-cutter", "INVALID_RANGE", src, start="0:09")
    fails("video-trimmer-cutter", "INVALID_RANGE", src, start="0:02", end="0:01")
    fails("video-trimmer-cutter", "INVALID_TIME", src, start="soon")


@needs_ffmpeg
def test_merger():
    clips = [("a.mp4", make_video(2.0, "320x240")), ("b.mp4", make_video(1.0, "160x120", 10, audio=False)), ("c.mp4", make_video(1.0, "640x360", 30))]
    r = call("video-merger-concatenator", clips, size="first", fps="25")
    i = probe(r.data)
    assert i["video"]["width"] == 320 and i["video"]["height"] == 240 and abs(i["duration"] - 4.0) < 0.4 and i["audio"] and r.meta["clips"] == 3
    r = call("video-merger-concatenator", clips[:2], size="1280x720", to="webm")
    i = probe(r.data, ".webm")
    assert (i["video"]["width"], i["video"]["height"]) == (1280, 720) and i["video"]["codec_name"] == "vp9"
    fails("video-merger-concatenator", "UNSUPPORTED_TYPE", [("a.mp4", make_video()), ("b.wav", at.synth_wav(1.0))])


@needs_ffmpeg
def test_resizer():
    r = call("video-resizer-aspect-ratio-cropper", ratio="9:16", fit="crop", height="480")
    i = probe(r.data)["video"]
    assert (i["width"], i["height"]) == (270, 480) and r.meta["width"] == 270
    r = call("video-resizer-aspect-ratio-cropper", ratio="1:1", fit="pad", height="240", bar_color="#ff0000")
    d = frame(r.data, 0.5)
    assert d.shape[:2] == (240, 240) and d[2, 120].tolist()[0] > 200 and d[2, 120][1] < 60 and d[120, 120].sum() > 100
    r = call("video-resizer-aspect-ratio-cropper", [("w.mp4", make_video(1.0, "640x360", 10))], ratio="original", height="240")
    assert (probe(r.data)["video"]["width"], probe(r.data)["video"]["height"]) == (426, 240)
    fails("video-resizer-aspect-ratio-cropper", "INVALID_COLOR", bar_color="red")


@needs_ffmpeg
def test_audio_extract_and_mute():
    r = call("video-to-audio-extractor", to="mp3", bitrate="128")
    i = probe(r.data, ".mp3")
    assert i["audio"]["codec_name"] == "mp3" and abs(i["duration"] - 2.0) < 0.2 and r.mime == "audio/mpeg" and r.filename == "clip.mp3"
    a, sr, _ = at.wav_decode(call("video-to-audio-extractor", to="wav").data)
    spec = np.abs(np.fft.rfft(a[:, 0] * np.hanning(len(a))))
    assert abs(np.argmax(spec) * sr / len(a) - 440) < 5
    fails("video-to-audio-extractor", "NO_AUDIO", [("s.mp4", make_video(audio=False))])
    m = call("video-mute-remove-audio")
    i = probe(m.data)
    assert i["audio"] is None and i["video"]["codec_name"] == "h264" and m.meta["audioTracksRemoved"] == 1
    fails("video-mute-remove-audio", "NO_AUDIO", [("s.mp4", make_video(audio=False))])


@needs_ffmpeg
def test_gif():
    from PIL import Image
    r = call("video-to-gif-converter", start="0:00", duration=1.0, fps=10, width=160)
    assert r.data[:6] in (b"GIF87a", b"GIF89a") and r.mime == "image/gif"
    im = Image.open(io.BytesIO(r.data))
    assert im.size == (160, 120) and 8 <= im.n_frames <= 12 and r.meta["fps"] == 10 and im.info.get("loop") == 0
    one = call("video-to-gif-converter", duration=1.0, fps=5, width=100, loop=False)
    assert "loop" not in Image.open(io.BytesIO(one.data)).info
    fails("video-to-gif-converter", "TOO_MANY_FRAMES", [("l.mp4", make_video(30.0, "160x120", 10, audio=False))], duration=30.0, fps=30)
    fails("video-to-gif-converter", "INVALID_RANGE", start="0:30")


@needs_ffmpeg
def test_speed():
    src = [("c.mp4", make_video(4.0))]
    r = call("video-speed-changer", src, speed=2.0)
    i = probe(r.data)
    assert abs(i["duration"] - 2.0) < 0.3 and i["audio"] and r.meta["audio"] == "kept"
    r = call("video-speed-changer", src, speed=0.5, audio="mute")
    i = probe(r.data)
    assert abs(i["duration"] - 8.0) < 0.5 and i["audio"] is None
    r = call("video-speed-changer", src, speed=4.0)
    assert abs(probe(r.data)["duration"] - 1.0) < 0.3


@needs_ffmpeg
def test_rotate_flip():
    r = call("video-rotate-flip-editor", rotate="90cw", flip="none")
    i = probe(r.data)["video"]
    assert (i["width"], i["height"]) == (240, 320)
    base = frame(make_video(), 0.5)
    rot = frame(r.data, 0.5)
    k = np.rot90(base, -1)
    assert np.abs(rot - k).mean() < 12
    h = frame(call("video-rotate-flip-editor", rotate="0", flip="h").data, 0.5)
    assert np.abs(h - base[:, ::-1]).mean() < 12 and np.abs(h - base).mean() > 5
    r = call("video-rotate-flip-editor", rotate="180", flip="none")
    assert np.abs(frame(r.data, 0.5) - base[::-1, ::-1]).mean() < 12
    fails("video-rotate-flip-editor", "NOTHING_TO_DO", rotate="0", flip="none")


@needs_ffmpeg
def test_media_error_is_clean():
    bad = b"\0\0\0\x18ftypisom\0\0\0\0isom" + b"junkjunk" * 40
    with pytest.raises(ToolError) as e:
        call("video-format-converter", [("broken.mp4", bad)])
    assert e.value.code in ("INVALID_MEDIA", "MEDIA_ERROR") and "/tmp" not in e.value.message and "av-" not in e.value.message


@needs_ffmpeg
def test_size_and_length_caps():
    fails("video-format-converter", "VIDEO_TOO_LARGE", [("big.mp4", make_video(0.2, "4098x64", 5, audio=False))])


_SKIP = frozenset() if HAVE else frozenset(_META)
_V = make_video() if HAVE else _DUMMY_MP4
_SAMPLES = {s: (lambda: [("clip.mp4", make_video() if HAVE else _DUMMY_MP4)]) for s in _META}
_SAMPLES["video-merger-concatenator"] = lambda: [("a.mp4", _V), ("b.mp4", _V)]
xcat.install(globals(), "video", "video", "cat_video", "video-tools", 10, ("av_common", "audio_tools", "video_tools"), _SAMPLES, skip_defaults=_SKIP)
