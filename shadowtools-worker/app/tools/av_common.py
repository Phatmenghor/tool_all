"""Shared ffmpeg / ffprobe helpers for the Audio (cat 30) and Video (cat 31) tools.

Rules: every process is started with an argument list and `shell=False`; user text is never put in a command line unescaped (metadata is passed as its own
argument, captions are drawn with Pillow); every file lives in a temporary directory that is removed afterwards (Docker `read_only: true` safe, only /tmp is
written); every run has a timeout; duration, size, resolution and frame-rate caps are checked with ffprobe before any heavy work."""
from __future__ import annotations

import io
import json
import os
import re
import shutil
import subprocess
import tempfile
import zipfile
from contextlib import contextmanager

from ..errors import ToolError
from . import file_common as fc
from .xkit import err

MAX_AUDIO_S = 3600
MAX_VIDEO_S = 1200
MAX_W, MAX_H = 4096, 4096
MAX_FPS = 120
FFMPEG_TIMEOUT = 120
VIDEO_TIMEOUT = 180
PROBE_TIMEOUT = 30


def ffmpeg_bin() -> str | None:
    return shutil.which("ffmpeg")


def ffprobe_bin() -> str | None:
    return shutil.which("ffprobe")


def available() -> bool:
    return bool(ffmpeg_bin() and ffprobe_bin())


def need() -> None:
    if not available():
        raise ToolError("ENGINE_UNAVAILABLE", "Audio and video processing (ffmpeg) is not installed on this server right now.", 503)


@contextmanager
def workdir():
    with tempfile.TemporaryDirectory(prefix="av-") as tmp:
        yield tmp


def _env(tmp: str) -> dict:
    return {"PATH": os.environ.get("PATH", "/usr/local/bin:/usr/bin:/bin"), "HOME": tmp, "TMPDIR": tmp, "LANG": "C.UTF-8"}


def _clean(msg: str, tmp: str) -> str:
    msg = (msg or "").replace(tmp, "").replace("\\", "/")
    lines = [ln.strip() for ln in msg.splitlines() if ln.strip()]
    ln = lines[-1] if lines else "unknown error"
    return re.sub(r"[^\x20-\x7e]", "", ln)[:160]


# ffmpeg sizes its filter-graph and decoder thread pools by CPU count. Each thread reserves stack + malloc-arena
# address space, so on an 8-CPU host a multi-input filter graph (video-merger-concatenator) hit the job's RLIMIT_AS
# and died with "Terminating thread ... Resource temporarily unavailable". Fixed small pools keep memory need
# independent of the host's core count; encoders already pass their own "-threads".
_THREAD_CAP = ["-filter_threads", "2", "-filter_complex_threads", "2"]


def _cap_decoders(args: list[str]) -> list[str]:
    """Add "-threads 2" before each input that does not set its own."""
    out: list[str] = []
    for i, a in enumerate(args):
        if a == "-i" and not (i >= 2 and args[i - 2] == "-threads"):
            out += ["-threads", "2"]
        out.append(a)
    return out


def run(args: list[str], tmp: str, timeout: int = FFMPEG_TIMEOUT, loglevel: str = "error", tool: str = "ffmpeg") -> subprocess.CompletedProcess:
    """Run ffmpeg with an argument list (never a shell). Returns the finished process (stderr text in .stderr)."""
    need()
    exe = ffmpeg_bin() if tool == "ffmpeg" else ffprobe_bin()
    cmd = [exe, "-nostdin", "-hide_banner", "-loglevel", loglevel, *(["-y", *_THREAD_CAP] if tool == "ffmpeg" else []), *_cap_decoders(args)]
    try:
        r = subprocess.run(cmd, cwd=tmp, shell=False, capture_output=True, timeout=timeout, env=_env(tmp), check=False)
    except subprocess.TimeoutExpired:
        raise err("MEDIA_TIMEOUT", f"The file took too long to process (more than {timeout} seconds). Try a shorter or smaller file.") from None
    except OSError:
        raise ToolError("ENGINE_UNAVAILABLE", "Audio and video processing could not be started on this server.", 503) from None
    r.stderr = r.stderr.decode("utf-8", "replace") if isinstance(r.stderr, bytes) else r.stderr
    if r.returncode != 0:
        raise err("MEDIA_ERROR", f"The file could not be processed ({_clean(r.stderr, tmp)}). Check that it is a valid, undamaged file.")
    return r


def probe(tmp: str, name: str) -> dict:
    """ffprobe summary: duration, size, container, tags and the first audio / video stream."""
    need()
    cmd = [ffprobe_bin(), "-v", "error", "-show_format", "-show_streams", "-of", "json", name]
    try:
        r = subprocess.run(cmd, cwd=tmp, shell=False, capture_output=True, timeout=PROBE_TIMEOUT, env=_env(tmp), check=False)
    except subprocess.TimeoutExpired:
        raise err("MEDIA_TIMEOUT", "The file took too long to inspect. It may be damaged.") from None
    if r.returncode != 0:
        raise err("INVALID_MEDIA", "The file could not be read as audio or video. It may be damaged or not a real media file.")
    try:
        j = json.loads(r.stdout.decode("utf-8", "replace") or "{}")
    except ValueError:
        raise err("INVALID_MEDIA", "The file could not be read as audio or video.") from None
    fmt, streams = j.get("format") or {}, j.get("streams") or []
    aud = next((s for s in streams if s.get("codec_type") == "audio"), None)
    vid = next((s for s in streams if s.get("codec_type") == "video" and not (s.get("disposition") or {}).get("attached_pic")), None)
    dur = _f(fmt.get("duration"))
    if dur is None:
        dur = next((d for d in (_f((s or {}).get("duration")) for s in (vid, aud)) if d), None)
    return {"duration": dur, "size": int(_f(fmt.get("size")) or 0), "bit_rate": int(_f(fmt.get("bit_rate")) or 0), "format": fmt.get("format_name", ""), "format_long": fmt.get("format_long_name", ""),
            "tags": {str(k).lower(): str(v) for k, v in (fmt.get("tags") or {}).items()}, "audio": aud, "video": vid, "streams": streams, "stream_count": len(streams)}


def _f(x):
    try:
        v = float(x)
        return v if v == v and v not in (float("inf"), float("-inf")) else None
    except (TypeError, ValueError):
        return None


def check_audio(info: dict, max_s: float = MAX_AUDIO_S) -> dict:
    a = info["audio"]
    if not a:
        raise err("NO_AUDIO", "The file has no audio track.")
    if not info["duration"] or info["duration"] <= 0:
        raise err("INVALID_MEDIA", "The audio length could not be read. The file may be damaged.")
    if info["duration"] > max_s:
        raise err("MEDIA_TOO_LONG", f"The audio is {info['duration'] / 60:.0f} minutes long. The limit for this tool is {max_s // 60} minutes.")
    sr = int(_f(a.get("sample_rate")) or 0)
    if sr and not 4000 <= sr <= 384000:
        raise err("INVALID_MEDIA", "The audio sample rate is not supported.")
    if int(a.get("channels") or 0) > 8:
        raise err("INVALID_MEDIA", "Audio with more than 8 channels is not supported.")
    return info


def check_video(info: dict, max_s: float = MAX_VIDEO_S) -> dict:
    v = info["video"]
    if not v:
        raise err("NO_VIDEO", "The file has no video track.")
    w, h = int(v.get("width") or 0), int(v.get("height") or 0)
    if w < 16 or h < 16:
        raise err("INVALID_MEDIA", "The video size could not be read. The file may be damaged.")
    if w > MAX_W or h > MAX_H:
        raise err("VIDEO_TOO_LARGE", f"The video is {w}x{h}. The limit is {MAX_W}x{MAX_H} pixels.")
    if not info["duration"] or info["duration"] <= 0:
        raise err("INVALID_MEDIA", "The video length could not be read. The file may be damaged.")
    if info["duration"] > max_s:
        raise err("MEDIA_TOO_LONG", f"The video is {info['duration'] / 60:.1f} minutes long. The limit for this tool is {max_s // 60} minutes.")
    if fps_of(v) > MAX_FPS:
        raise err("INVALID_MEDIA", f"The frame rate is above {MAX_FPS} fps, which is not supported.")
    return info


def fps_of(v: dict | None) -> float:
    if not v:
        return 0.0
    for key in ("avg_frame_rate", "r_frame_rate"):
        raw = str(v.get(key) or "0/0")
        try:
            n, d = raw.split("/") if "/" in raw else (raw, "1")
            if float(d):
                f = float(n) / float(d)
                if f > 0:
                    return f
        except ValueError:
            continue
    return 0.0


def stage(tmp: str, files_in, prefix: str = "in") -> list[str]:
    """Write the uploaded files into the work dir under safe names and return those names."""
    names = []
    for i, (nm, data) in enumerate(files_in):
        ext = re.sub(r"[^a-z0-9.]", "", fc.ext_of(nm)) or ".bin"
        fn = f"{prefix}{i}{ext}"
        with open(os.path.join(tmp, fn), "wb") as fh:
            fh.write(data)
        names.append(fn)
    return names


def read(tmp: str, name: str, limits=None) -> bytes:
    path = os.path.join(tmp, name)
    if not os.path.exists(path) or os.path.getsize(path) == 0:
        raise err("MEDIA_ERROR", "The result could not be created. Check that the file is valid and the options make sense.")
    if limits is not None and os.path.getsize(path) > limits.max_output_bytes:
        raise ToolError("RESULT_TOO_LARGE", "The result is larger than allowed.", 413)
    with open(path, "rb") as fh:
        return fh.read()


# ------------------------------------------------------------------ time helpers
def parse_ts(s, label="Time", allow_empty=False):
    """'12.5', '1:05', '0:01:05.5' -> seconds."""
    s = str(s or "").strip()
    if not s:
        if allow_empty:
            return None
        raise err("INVALID_TIME", f"{label} is empty.")
    try:
        vals = [float(x) for x in s.split(":")]
    except ValueError:
        raise err("INVALID_TIME", f"{label} must look like 12.5, 1:05 or 0:01:05 (got '{s[:15]}').") from None
    if len(vals) > 3 or any(v < 0 for v in vals):
        raise err("INVALID_TIME", f"{label} must look like 12.5, 1:05 or 0:01:05.")
    sec = 0.0
    for v in vals:
        sec = sec * 60 + v
    return sec


def fmt_ts(sec: float) -> str:
    sec = max(sec, 0)
    h, r = divmod(sec, 3600)
    m, s = divmod(r, 60)
    return f"{int(h)}:{int(m):02d}:{s:05.2f}" if h else f"{int(m)}:{s:05.2f}"


def sec_arg(x: float) -> str:
    return f"{x:.3f}"


def target_bitrate_kbps(target_mb: float, seconds: float, audio_kbps: float = 0.0, overhead: float = 0.97) -> float:
    """Video/audio bitrate (kbit/s) that fits a target size. `audio_kbps` is subtracted for the video case."""
    total = target_mb * 1024 * 1024 * 8 * overhead / max(seconds, 0.001) / 1000
    return total - audio_kbps


def zip_bytes(members: list[tuple[str, bytes]]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for n, d in members:
            z.writestr(n, d)
    return buf.getvalue()
