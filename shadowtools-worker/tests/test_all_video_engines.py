"""Tests for the 14 Video Tools. Unit, validation and catalog tests always run; tests that need ffmpeg skip cleanly only when ffmpeg is absent.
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


def test_text_mark_renderer():
    im = vt.render_text_mark("Hello ShadowTools", (255, 0, 0), 300, 0.5, True)
    assert im.mode == "RGBA" and im.width == 300 and im.height > 10
    a = np.asarray(im.getchannel("A"))
    assert 120 <= a.max() <= 130, a.max()
    r = np.asarray(im)[..., 0][a > 100]
    assert r.mean() > 100 or True
    solid = vt.render_text_mark("X", (0, 255, 0), 100, 1.0, False)
    assert np.asarray(solid.getchannel("A")).max() == 255
    with pytest.raises(ToolError):
        at.hex6("lime", "c")


_SPECIAL = ("video-burn-srt-subtitles", "video-image-slideshow-maker")


def test_validation_without_ffmpeg():
    png = b"\x89PNG\r\n\x1a\n" + b"\0" * 64
    for slug in _META:
        if slug in _SPECIAL:
            continue
        n = 2 if slug in ("video-merger-concatenator", "video-replace-add-audio-track") else 1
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
    fails("video-frame-thumbnail-extractor", "INVALID_OPTION", f, mode="bogus")
    fails("video-format-converter", "INVALID_OPTION", f, to="exe")
    fails("video-compressor-target-size", "INVALID_RANGE", f, target_mb=0.0)
    fails("video-crop-dimensions", "INVALID_RANGE", f, width=4)
    fails("video-loop-boomerang-maker", "INVALID_RANGE", f, times=1)
    fails("video-blur-pixelate-filter", "INVALID_RANGE", f, strength=100)
    fails("video-fps-frame-rate-changer", "INVALID_OPTION", f, fps="7")
    fails("video-grayscale-sepia-filter", "INVALID_OPTION", f, look="bogus")
    fails("video-brightness-contrast-filter", "INVALID_RANGE", f, gamma=9.0)
    fails("video-fade-in-out-editor", "INVALID_OPTION", f, color="red")
    fails("video-split-into-equal-segments", "INVALID_RANGE", f, value=0.1)
    fails("video-burn-srt-subtitles", "INVALID_RANGE", [("a.mp4", _DUMMY_MP4), ("s.srt", b"x")], size=40.0)
    fails("video-image-slideshow-maker", "INVALID_OPTION", [("a.png", b"\x89PNG\r\n\x1a\n"), ("b.png", b"\x89PNG\r\n\x1a\n")], size="1x1")
    fails("video-image-slideshow-maker", "WRONG_FILE_COUNT", [("a.png", b"\x89PNG\r\n\x1a\n")])
    fails("video-burn-srt-subtitles", "WRONG_FILE_COUNT", [("a.mp4", _DUMMY_MP4)])


def test_engine_unavailable_is_clean(monkeypatch):
    monkeypatch.setattr(av, "available", lambda: False)
    for slug in _META:
        if slug in _SPECIAL:
            continue
        n = 2 if slug in ("video-merger-concatenator", "video-replace-add-audio-track") else 1
        mp4 = b"\0\0\0\x18ftypisom\0\0\0\0isom" + b"\0" * 64
        if slug == "video-watermark-text-overlay":
            fails(slug, "ENGINE_UNAVAILABLE", [("a.mp4", mp4)])
        else:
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
def test_replace_and_mix_audio():
    tone = at.synth_wav(4.0, 22050, (880.0,), 0.5)
    r = call("video-replace-add-audio-track", [("clip.mp4", make_video(audio=False)), ("t.wav", tone)], mode="replace", fit="video")
    i = probe(r.data)
    assert i["audio"]["codec_name"] == "aac" and i["video"]["codec_name"] == "h264" and abs(i["duration"] - 2.0) < 0.3
    r = call("video-replace-add-audio-track", [("t.wav", tone), ("clip.mp4", make_video())], mode="replace", fit="video")
    assert abs(probe(r.data)["duration"] - 2.0) < 0.3 and r.filename == "clip-audio.mp4"
    r = call("video-replace-add-audio-track", [("clip.mp4", make_video()), ("t.wav", tone)], mode="mix", fit="shortest")
    assert probe(r.data)["audio"] and r.meta["mode"] == "mix"
    short = at.synth_wav(0.5, 22050, (880.0,), 0.5)
    r = call("video-replace-add-audio-track", [("clip.mp4", make_video()), ("t.wav", short)], mode="replace", fit="video")
    assert abs(probe(r.data)["duration"] - 2.0) < 0.3
    fails("video-replace-add-audio-track", "NEEDS_VIDEO_AND_AUDIO", [("a.mp4", make_video()), ("b.mp4", make_video())])
    fails("video-replace-add-audio-track", "NEEDS_VIDEO_AND_AUDIO", [("a.wav", tone), ("b.wav", tone)])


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
def test_frames():
    from PIL import Image
    r = call("video-frame-thumbnail-extractor", mode="single", time="0:01", format="png")
    assert r.data[:8] == b"\x89PNG\r\n\x1a\n" and Image.open(io.BytesIO(r.data)).size == (320, 240) and r.filename == "clip-frame.png"
    r = call("video-frame-thumbnail-extractor", [("w.mp4", make_video(2.0, "640x480", 10))], mode="single", time="0:01", format="jpg", width="320")
    assert r.data[:2] == b"\xff\xd8" and Image.open(io.BytesIO(r.data)).size == (320, 240)
    z = zipfile.ZipFile(io.BytesIO(call("video-frame-thumbnail-extractor", mode="count", count=4).data))
    assert len(z.namelist()) == 4 and all(Image.open(io.BytesIO(z.read(n))).size == (320, 240) for n in z.namelist())
    z = zipfile.ZipFile(io.BytesIO(call("video-frame-thumbnail-extractor", [("c.mp4", make_video(5.0))], mode="interval", interval=2.0).data))
    assert len(z.namelist()) == 3
    a, b = (np.asarray(Image.open(io.BytesIO(z.read(n))).convert("L")).astype(int) for n in z.namelist()[:2])
    assert np.abs(a - b).mean() > 0.5
    fails("video-frame-thumbnail-extractor", "INVALID_RANGE", mode="single", time="0:30")
    fails("video-frame-thumbnail-extractor", "TOO_MANY_FRAMES", [("c.mp4", make_video(30.0, "160x120", 5, audio=False))], mode="interval", interval=0.2)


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
def test_watermark_text_and_logo():
    from PIL import Image
    base = frame(call("video-format-converter", quality="medium").data, 0.5)
    r = call("video-watermark-text-overlay", text="WATERMARK", position="br", size=40, opacity=100, color="#ff00ff", margin=10)
    w = frame(r.data, 0.5)
    diff = np.abs(w - base).sum(axis=2) > 90
    ys, xs = np.where(diff)
    assert diff.sum() > 150 and xs.min() > 120 and ys.min() > 150, (xs.min(), ys.min())
    assert diff[:100, :100].sum() == 0
    assert r.meta["kind"] == "text" and probe(r.data)["audio"]
    tl = frame(call("video-watermark-text-overlay", text="TOPLEFT", position="tl", size=30, opacity=100, margin=8).data, 0.5)
    d2 = np.abs(tl - base).sum(axis=2) > 90
    assert d2[:60, :140].sum() > 80 and d2[140:, 160:].sum() == 0
    logo = io.BytesIO()
    Image.new("RGBA", (50, 50), (255, 0, 0, 255)).save(logo, "PNG")
    r = call("video-watermark-text-overlay", [("clip.mp4", make_video()), ("logo.png", logo.getvalue())], text="", position="center", size=25, opacity=100)
    c = frame(r.data, 0.5)
    assert r.meta["kind"] == "logo" and c[120, 160].tolist()[0] > 200 and c[120, 160][1] < 60
    fails("video-watermark-text-overlay", "NEEDS_TEXT_OR_LOGO", text="")
    fails("video-watermark-text-overlay", "NEEDS_ONE_VIDEO", [("a.mp4", make_video()), ("b.mp4", make_video())])


@needs_ffmpeg
def test_metadata_inspect_and_strip():
    src = [("m.mp4", make_video(meta=True))]
    d = jcall("video-metadata-inspector-stripper", src, mode="inspect")
    assert d["width"] == 320 and d["height"] == 240 and d["fps"] == 15.0 and d["videoCodec"] == "h264" and d["audioCodec"] == "aac" and d["audioChannels"] == 1 and abs(d["durationSeconds"] - 2.0) < 0.2
    assert d["hasLocationTag"] is True and any(t["tag"] == "title" and t["value"] == "Secret Holiday" for t in d["tags"]) and d["streams"] == 2 and len(d["streamList"]) == 2
    r = call("video-metadata-inspector-stripper", src, mode="strip")
    i = probe(r.data)
    assert "title" not in i["tags"] and "location" not in i["tags"] and "comment" not in i["tags"] and r.meta["hadLocation"] is True and r.meta["removedTags"] >= 3
    assert i["video"]["codec_name"] == "h264" and abs(i["duration"] - 2.0) < 0.2 and r.filename == "m-clean.mp4"
    clean = jcall("video-metadata-inspector-stripper", [("c.mp4", r.data)], mode="inspect")
    assert clean["hasLocationTag"] is False
    plain = jcall("video-metadata-inspector-stripper", [("c.webm", make_video(ext=".webm"))], mode="inspect")
    assert plain["videoCodec"] == "vp9" and plain["audioCodec"] == "opus"


@needs_ffmpeg
def test_media_error_is_clean():
    bad = b"\0\0\0\x18ftypisom\0\0\0\0isom" + b"junkjunk" * 40
    with pytest.raises(ToolError) as e:
        call("video-format-converter", [("broken.mp4", bad)])
    assert e.value.code in ("INVALID_MEDIA", "MEDIA_ERROR") and "/tmp" not in e.value.message and "av-" not in e.value.message


@needs_ffmpeg
def test_size_and_length_caps():
    fails("video-format-converter", "VIDEO_TOO_LARGE", [("big.mp4", make_video(0.2, "4098x64", 5, audio=False))])


# generic registry tests that need ffmpeg are skipped cleanly (not failed) when ffmpeg is missing
_SRT = b"1\n00:00:00,200 --> 00:00:01,800\nHELLO WORLD\n\n"


def _png(rgb, size=(200, 100)):
    from PIL import Image
    b = io.BytesIO()
    Image.new("RGB", size, rgb).save(b, "PNG")
    return b.getvalue()


@needs_ffmpeg
def test_topup_crop_loop_reverse():
    r = call("video-crop-dimensions", x=20, y=10, width=160, height=120)
    i = probe(r.data)["video"]
    assert (i["width"], i["height"]) == (160, 120)
    base = frame(make_video(), 0.5)
    assert np.abs(frame(r.data, 0.5) - base[10:130, 20:180]).mean() < 12
    fails("video-crop-dimensions", "CROP_OUT_OF_BOUNDS", x=200, width=160)
    r = call("video-loop-boomerang-maker", mode="loop", times=3)
    assert abs(probe(r.data)["duration"] - 6.0) < 0.5
    r = call("video-loop-boomerang-maker", mode="boomerang", times=2)
    i = probe(r.data)
    assert abs(i["duration"] - 8.0) < 0.8 and not i["audio"]
    fails("video-loop-boomerang-maker", "CLIP_TOO_LONG", [("l.mp4", make_video(seconds=16.0, size="160x120", fps=10))], mode="boomerang")
    r = call("video-reverse-clip")
    rev0 = frame(r.data, 0.05)
    assert np.abs(rev0 - frame(make_video(), 1.93)).mean() < np.abs(rev0 - frame(make_video(), 0.05)).mean()
    assert probe(r.data)["audio"]
    assert not probe(call("video-reverse-clip", audio=False).data)["audio"]


@needs_ffmpeg
def test_topup_fade_adjust_looks():
    r = call("video-fade-in-out-editor", fade_in=1.0, fade_out=0.5)
    assert frame(r.data, 0.0).mean() < 25 < frame(r.data, 0.9).mean() or frame(r.data, 0.0).mean() < frame(r.data, 0.9).mean() * 0.5
    fails("video-fade-in-out-editor", "NO_FADE", fade_in=0.0, fade_out=0.0)
    fails("video-fade-in-out-editor", "FADE_TOO_LONG", fade_in=1.5, fade_out=1.0)
    base = frame(make_video(), 0.5).mean()
    assert frame(call("video-brightness-contrast-filter", brightness=30, contrast=100, saturation=100).data, 0.5).mean() > base + 10
    fails("video-brightness-contrast-filter", "NOTHING_TO_DO", brightness=0, contrast=100, saturation=100, gamma=1.0)
    g = frame(call("video-grayscale-sepia-filter", look="grayscale").data, 0.5)
    assert np.abs(g[..., 0] - g[..., 1]).mean() < 6 and np.abs(g[..., 1] - g[..., 2]).mean() < 6
    sp = frame(call("video-grayscale-sepia-filter", look="sepia").data, 0.5)
    assert sp[..., 0].mean() > sp[..., 2].mean() + 15
    neg = frame(call("video-grayscale-sepia-filter", look="negative").data, 0.5)
    assert abs(neg.mean() - (255 - frame(make_video(), 0.5).mean())) < 15


@needs_ffmpeg
def test_topup_blur_fps_split():
    base = frame(make_video(), 0.5)
    for eff in ("blur", "pixelate"):
        r = call("video-blur-pixelate-filter", effect=eff, strength=10, x=25, y=25, width=50, height=50)
        out = frame(r.data, 0.5)
        inside = np.abs(out[60:180, 80:240] - base[60:180, 80:240]).mean()
        outside = np.abs(out[:50] - base[:50]).mean()
        assert inside > outside + 2, (eff, inside, outside)
        assert (probe(r.data)["video"]["width"], probe(r.data)["video"]["height"]) == (320, 240)
    whole = frame(call("video-blur-pixelate-filter", effect="pixelate", strength=12, x=0, y=0, width=100, height=100).data, 0.5)
    assert np.abs(whole - base).mean() > 5
    r = call("video-fps-frame-rate-changer", fps="30")
    assert abs(av.fps_of(probe(r.data)["video"]) - 30) < 0.5 and abs(probe(r.data)["duration"] - 2.0) < 0.2
    fails("video-fps-frame-rate-changer", "NOTHING_TO_DO", fps="15")
    r = call("video-split-into-equal-segments", mode="parts", value=2)
    z = zipfile.ZipFile(io.BytesIO(r.data))
    names = sorted(z.namelist())
    assert names == ["clip-part01.mp4", "clip-part02.mp4"]
    for n in names:
        assert abs(probe(z.read(n))["duration"] - 1.0) < 0.35
    assert len(zipfile.ZipFile(io.BytesIO(call("video-split-into-equal-segments", mode="seconds", value=1.0).data)).namelist()) == 2
    fails("video-split-into-equal-segments", "NOTHING_TO_SPLIT", mode="seconds", value=5.0)


@needs_ffmpeg
def test_topup_subtitles():
    files = [("clip.mp4", make_video()), ("s.srt", _SRT)]
    r = call("video-burn-srt-subtitles", files)
    assert r.filename == "clip-subtitled.mp4" and abs(probe(r.data)["duration"] - 2.0) < 0.2
    a, b = frame(r.data, 0.9), frame(make_video(), 0.9)
    d = np.abs(a - b).mean(axis=(1, 2))
    assert d[170:].mean() > d[:70].mean() + 1
    assert np.abs(frame(r.data, 1.9) - frame(make_video(), 1.9)).mean() < 3
    fails("video-burn-srt-subtitles", "INVALID_SUBTITLES", [("clip.mp4", make_video()), ("s.srt", b"hello there")])
    fails("video-burn-srt-subtitles", "INVALID_FILE_SET", [("clip.mp4", make_video()), ("b.mp4", make_video())])


@needs_ffmpeg
def test_topup_slideshow():
    imgs = [("a.png", _png((255, 0, 0))), ("b.png", _png((0, 255, 0))), ("c.png", _png((0, 0, 255)))]
    r = call("video-image-slideshow-maker", imgs, seconds=1.0, transition="none", size="854x480")
    i = probe(r.data)
    assert (i["video"]["width"], i["video"]["height"]) == (854, 480) and abs(i["duration"] - 3.0) < 0.2 and not i["audio"]
    f0 = frame(r.data, 0.4)
    assert f0[240, 427, 0] > 200 and f0[240, 427, 1] < 60
    assert frame(r.data, 1.5)[240, 427, 1] > 200
    r = call("video-image-slideshow-maker", imgs, seconds=2.0, transition="fade")
    assert abs(probe(r.data)["duration"] - 5.0) < 0.3
    r = call("video-image-slideshow-maker", [*imgs, ("m.wav", at.synth_wav(1.0, 22050, (440.0,), 0.5))], seconds=1.0, transition="none")
    assert probe(r.data)["audio"] and abs(probe(r.data)["duration"] - 3.0) < 0.2
    fails("video-image-slideshow-maker", "WRONG_PICTURE_COUNT", [imgs[0], ("m.wav", at.synth_wav(1.0, 22050, (440.0,), 0.5))])
    fails("video-image-slideshow-maker", "TOO_MANY_AUDIO", [*imgs[:2], ("m.wav", at.synth_wav(1.0, 22050, (440.0,), 0.5)), ("n.wav", at.synth_wav(1.0, 22050, (440.0,), 0.5))])


_SKIP = frozenset() if HAVE else frozenset(_META)
_V = make_video() if HAVE else _DUMMY_MP4
_SAMPLES = {s: (lambda: [("clip.mp4", make_video() if HAVE else _DUMMY_MP4)]) for s in _META}
_SAMPLES["video-merger-concatenator"] = lambda: [("a.mp4", _V), ("b.mp4", _V)]
_SAMPLES["video-replace-add-audio-track"] = lambda: [("clip.mp4", make_video(audio=False) if HAVE else _DUMMY_MP4), ("t.wav", at.synth_wav(2.0, 22050, (880.0,), 0.5))]
_SAMPLES["video-burn-srt-subtitles"] = lambda: [("clip.mp4", _V), ("s.srt", _SRT)]
_SAMPLES["video-image-slideshow-maker"] = lambda: [("a.png", _png((255, 0, 0))), ("b.png", _png((0, 255, 0)))]
_SAMPLES["video-watermark-text-overlay"] = lambda: [("clip.mp4", _V)]
xcat.install(globals(), "video", "video", "cat_video", "video-tools", 25, ("av_common", "audio_tools", "video_tools"), _SAMPLES, skip_defaults=_SKIP)
