"""Category 31: Video Tools (cat_video). 14 tools on ffmpeg / ffprobe (argument lists, shell=False, temp dir only, hard timeouts). No network and no AI.
Watermark text is drawn with Pillow and overlaid, so ffmpeg's drawtext (and its font lookup) is never used."""
from __future__ import annotations

import io
import math
import re

from . import av_common as av
from . import xkit
from .audio_tools import FMT as AFMT, hex6
from .gif_common import zip_bytes
from .xkit import binary, boolean, err, num, rep, sel, stem_of, text, tool

CAT = "video"
xkit.group_limits(CAT, {
    "convert": "Upload MP4, MOV, MKV, WEBM, AVI or M4V videos (the file's real content is checked, so a renamed file is refused). Videos can be up to 20 minutes and 4096 x 4096 pixels, at up to 120 frames per second. Files are processed on our server with ffmpeg and deleted shortly afterwards.",
    "edit": "Upload MP4, MOV, MKV, WEBM, AVI or M4V videos of up to 20 minutes. Every job has a time limit, so very long or very large videos may be refused. Re-encoding can lower quality slightly. Files are deleted shortly after processing.",
    "export": "Upload MP4, MOV, MKV, WEBM, AVI or M4V videos of up to 20 minutes. Results are limited in size and number (for example up to 60 frames or 30 seconds of GIF). Files are read on our server, never shared, and deleted shortly afterwards.",
})
VIDEO_EXTS = [".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"]
VID_KINDS = ("mp4", "mkv", "avi")
AUD_EXTS = [".mp3", ".wav", ".flac", ".ogg", ".m4a", ".aac", ".opus", ".wma"]
AUD_KINDS = ("wav", "mp3", "flac", "ogg", "wma", "aac")
VFILE = xkit.files_spec("Video file", VIDEO_EXTS, 1, 1, VID_KINDS)
CONT = {"mp4": (".mp4", "video/mp4"), "mov": (".mov", "video/quicktime"), "mkv": (".mkv", "video/x-matroska"), "webm": (".webm", "video/webm"), "avi": (".avi", "video/x-msvideo")}
CONT_OPTS = [("mp4", "MP4 (H.264, works everywhere)"), ("webm", "WebM (VP9, for the web)"), ("mov", "MOV (QuickTime)"), ("mkv", "MKV (Matroska)"), ("avi", "AVI (older players)")]
SAME_OPTS = [("same", "Same format as the original")] + CONT_OPTS
QUALITY = {"high": 20, "medium": 24, "low": 29}
Q_OPTS = [("high", "High quality (bigger file)"), ("medium", "Balanced"), ("low", "Small file (lower quality)")]
H_OPTS = [("0", "Keep original size"), ("1080", "1080p"), ("720", "720p"), ("480", "480p"), ("360", "360p"), ("240", "240p")]


# ------------------------------------------------------------------ helpers
def open_video(tmp, files_in, max_s=av.MAX_VIDEO_S):
    av.need()
    (src,) = av.stage(tmp, files_in)
    return src, av.check_video(av.probe(tmp, src), max_s)


def same_container(name: str, data: bytes) -> str:
    ext = re.sub(r"[^a-z0-9]", "", (name or "").lower().rsplit(".", 1)[-1] if "." in (name or "") else "")
    if ext in CONT:
        return ext
    if ext == "m4v":
        return "mp4"
    kind = xkit.sniff(data)
    return {"mkv": "mkv", "avi": "avi"}.get(kind or "", "mp4")


def pick_container(p, files_in, key="to") -> str:
    v = p[key]
    return same_container(files_in[0][0], files_in[0][1]) if v == "same" else v


def venc(cont: str, crf: int = 24) -> list[str]:
    """Video encoder arguments for a container."""
    if cont == "webm":
        return ["-c:v", "libvpx-vp9", "-crf", str(crf + 4), "-b:v", "0", "-deadline", "realtime", "-cpu-used", "8", "-row-mt", "1", "-pix_fmt", "yuv420p"]
    return ["-c:v", "libx264", "-preset", "veryfast", "-crf", str(crf), "-pix_fmt", "yuv420p", "-threads", "2"]


def aenc(cont: str, kbps: int = 128) -> list[str]:
    return {"webm": ["-c:a", "libopus", "-b:a", f"{min(kbps, 128)}k", "-ar", "48000"], "avi": ["-c:a", "libmp3lame", "-b:a", f"{kbps}k"]}.get(cont, ["-c:a", "aac", "-b:a", f"{kbps}k"])


def tail(cont: str) -> list[str]:
    return ["-movflags", "+faststart"] if cont in ("mp4", "mov") else []


def even(x: float) -> int:
    return max(2, int(round(x / 2.0)) * 2)


def scale_h(info, h: int) -> str:
    """scale filter that only ever shrinks to height h (0 = keep)."""
    v = info["video"]
    return f"scale=-2:{even(h)}" if h and int(v["height"]) > h else ""


def vf(*parts) -> list[str]:
    f = ",".join(x for x in parts if x)
    return ["-vf", f] if f else []


def has_audio(info) -> bool:
    return bool(info["audio"])


def out_video(p, tmp, files_in, out, cont, suffix, limits, meta=None):
    data = av.read(tmp, out, limits)
    m = {**(meta or {}), "format": cont, "bytes": len(data)}
    return binary(p, data, f"{stem_of(files_in)}-{suffix}{CONT[cont][0]}", CONT[cont][1], limits, m)


def vrun(args, tmp, timeout=av.VIDEO_TIMEOUT):
    return av.run(args, tmp, timeout)


def _fps(info) -> float:
    return av.fps_of(info["video"]) or 25.0


def _rot(info) -> int:
    v = info["video"]
    try:
        r = int(float((v.get("tags") or {}).get("rotate") or 0))
    except ValueError:
        r = 0
    for sd in v.get("side_data_list") or []:
        if "rotation" in sd:
            try:
                r = int(float(sd["rotation"]))
            except (TypeError, ValueError):
                pass
    return r % 360


# ------------------------------------------------------------------ 1
@tool(CAT, "video-format-converter", "convert", "Video Format Converter", "ឧបករណ៍បំលែងទ្រង់ទ្រាយវីដេអូ",
      "Convert a video to MP4, WebM, MOV, MKV or AVI with H.264 or VP9 video and AAC or Opus audio, with a quality choice and an optional smaller size.",
      "បំលែងវីដេអូទៅជា MP4 WebM MOV MKV ឬ AVI ជាមួយវីដេអូ H.264 ឬ VP9 និងសំឡេង AAC ឬ Opus ជាមួយជម្រើសគុណភាព និងទំហំតូចជាងបើចង់។",
      [sel("to", "Convert to", "mp4", CONT_OPTS), sel("quality", "Quality", "medium", Q_OPTS), sel("height", "Maximum height", "0", H_OPTS)], VFILE, "video")
def video_format_converter(p, files_in, limits):
    cont = p["to"]
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        out = f"out{CONT[cont][0]}"
        vrun(["-i", src, "-map", "0:v:0", "-map", "0:a:0?", *vf(scale_h(info, int(p["height"]))), *venc(cont, QUALITY[p["quality"]]), *aenc(cont), *tail(cont), out], tmp)
        return out_video(p, tmp, files_in, out, cont, "converted", limits, {"originalBytes": len(files_in[0][1]), "durationSeconds": round(info["duration"], 2)})


# ------------------------------------------------------------------ 2
_TARGETS = {"discord": 10.0, "whatsapp": 16.0, "email": 20.0, "web": 5.0}


@tool(CAT, "video-compressor-target-size", "convert", "Video Compressor & Target Size", "ឧបករណ៍បង្រួមវីដេអូ និងកំណត់ទំហំគោលដៅ",
      "Shrink a video by quality, or aim for a target file size such as Discord, WhatsApp, email or a custom number of megabytes using a two-pass encode.",
      "បង្រួមវីដេអូតាមគុណភាព ឬកំណត់ទំហំឯកសារគោលដៅដូចជា Discord WhatsApp អ៊ីមែល ឬចំនួន MB ផ្ទាល់ខ្លួន ដោយប្រើការអ៊ិនកូដពីរដង។",
      [sel("mode", "How to shrink", "target", [("quality", "By quality (CRF)"), ("target", "To a target size")]), sel("preset", "Target for", "custom", [("custom", "Custom size (below)"), ("discord", "Discord (10 MB)"), ("whatsapp", "WhatsApp (16 MB)"), ("email", "Email (20 MB)"), ("web", "Web page (5 MB)")]),
       num("target_mb", "Custom target size (MB)", 5.0, 0.1, 2000), sel("quality", "Quality (for 'By quality')", "low", Q_OPTS), sel("height", "Maximum height", "0", H_OPTS)], VFILE, "video")
def video_compressor_target_size(p, files_in, limits):
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        dur, v = info["duration"], info["video"]
        out = "out.mp4"
        meta = {"mode": p["mode"], "originalBytes": len(files_in[0][1])}
        ah = int(p["height"])
        if p["mode"] == "quality":
            vrun(["-i", src, "-map", "0:v:0", "-map", "0:a:0?", *vf(scale_h(info, ah)), *venc("mp4", QUALITY[p["quality"]] + 2), *aenc("mp4", 96), *tail("mp4"), out], tmp)
        else:
            mb = _TARGETS.get(p["preset"], p["target_mb"]) if p["preset"] != "custom" else p["target_mb"]
            a_kbps = 64 if has_audio(info) else 0
            total = av.target_bitrate_kbps(mb, dur, 0.0)
            vk = int(total - a_kbps)
            if vk < 40:
                raise err("TARGET_TOO_SMALL", f"{mb:g} MB is too small for {dur:.0f} seconds of video. Choose a larger size or trim the video first.")
            w0, h0, fps = int(v["width"]), int(v["height"]), min(_fps(info), 60.0)
            h = h0 if not ah else min(h0, ah)
            for cand in [h] + [x for x in (1080, 720, 480, 360, 240) if x < h]:
                if vk * 1000 / (cand * (w0 / h0) * cand * fps) >= 0.045 or cand == 240:
                    h = cand
                    break
            sc = f"scale=-2:{even(h)}" if h != h0 else ""
            common = ["-i", src, "-map", "0:v:0", *vf(sc), "-c:v", "libx264", "-preset", "veryfast", "-b:v", f"{vk}k", "-maxrate", f"{int(vk * 1.5)}k", "-bufsize", f"{vk * 2}k", "-pix_fmt", "yuv420p", "-threads", "2"]
            vrun([*common, "-pass", "1", "-passlogfile", "ffpass", "-an", "-f", "null", "-"], tmp)
            vrun([*common, "-pass", "2", "-passlogfile", "ffpass", *(["-map", "0:a:0", "-c:a", "aac", "-b:a", f"{a_kbps}k", "-ac", "2"] if a_kbps else []), *tail("mp4"), out], tmp)
            meta.update({"targetMegabytes": mb, "videoKbps": vk, "height": h})
        data = av.read(tmp, out, limits)
        meta.update({"bytes": len(data), "megabytes": round(len(data) / 1048576, 3), "savedPercent": round((1 - len(data) / max(1, len(files_in[0][1]))) * 100, 1)})
        return binary(p, data, f"{stem_of(files_in)}-compressed.mp4", "video/mp4", limits, meta)


# ------------------------------------------------------------------ 3
@tool(CAT, "video-trimmer-cutter", "edit", "Video Trimmer & Cutter", "ឧបករណ៍កាត់វីដេអូ",
      "Cut a clip out of a video between a start and an end time. Fast mode copies the video without re-encoding; accurate mode re-encodes for a frame-exact cut.",
      "កាត់ឈុតមួយពីវីដេអូរវាងពេលចាប់ផ្តើម និងពេលបញ្ចប់។ របៀបលឿនចម្លងវីដេអូដោយមិនអ៊ិនកូដឡើងវិញ របៀបត្រឹមត្រូវអ៊ិនកូដឡើងវិញដើម្បីកាត់ត្រឹមស៊ុម។",
      [text("start", "Start time (e.g. 0:30 or 12.5)", "0:00", "0:30", "0:00"), text("end", "End time (empty = to the end)", "", "1:45", "0:01"), sel("mode", "Cut method", "accurate", [("fast", "Fast (no re-encode, nearest keyframe)"), ("accurate", "Accurate (re-encode)")]), sel("quality", "Quality (accurate mode)", "high", Q_OPTS)], VFILE, "video")
def video_trimmer_cutter(p, files_in, limits):
    cont = same_container(files_in[0][0], files_in[0][1])
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        dur = info["duration"]
        s = av.parse_ts(p["start"]) or 0.0
        e = av.parse_ts(p["end"], allow_empty=True)
        e = dur if e is None or e > dur else e
        if s >= dur:
            raise err("INVALID_RANGE", f"The start time is after the end of the video ({av.fmt_ts(dur)}).")
        if e <= s:
            raise err("INVALID_RANGE", "The end time must be after the start time.")
        length = e - s
        out = f"out{CONT[cont][0]}"
        if p["mode"] == "fast":
            vrun(["-ss", av.sec_arg(s), "-i", src, "-t", av.sec_arg(length), "-map", "0:v:0", "-map", "0:a:0?", "-c", "copy", "-avoid_negative_ts", "make_zero", *tail(cont), out], tmp)
        else:
            vrun(["-ss", av.sec_arg(s), "-i", src, "-t", av.sec_arg(length), "-map", "0:v:0", "-map", "0:a:0?", *venc(cont, QUALITY[p["quality"]]), *aenc(cont), *tail(cont), out], tmp)
        return out_video(p, tmp, files_in, out, cont, "cut", limits, {"startSeconds": round(s, 3), "endSeconds": round(e, 3), "lengthSeconds": round(length, 3), "mode": p["mode"]})


# ------------------------------------------------------------------ 4
@tool(CAT, "video-merger-concatenator", "edit", "Video Merger & Concatenator", "ឧបករណ៍ភ្ជាប់វីដេអូ",
      "Join 2 to 10 video clips into one. Clips are matched to the same size, frame rate and sound so they play together smoothly, and clips with no audio get silence.",
      "ភ្ជាប់ឈុតវីដេអូ 2 ដល់ 10 ទៅជាមួយ។ ឈុតត្រូវបានកែឱ្យមានទំហំ ល្បឿនស៊ុម និងសំឡេងដូចគ្នា ហើយឈុតគ្មានសំឡេងទទួលបានភាពស្ងាត់។",
      [sel("size", "Output size", "first", [("first", "Same as the first clip"), ("1920x1080", "1920 x 1080"), ("1280x720", "1280 x 720"), ("854x480", "854 x 480"), ("1080x1920", "1080 x 1920 (vertical)")]), sel("fps", "Frame rate", "30", [("24", "24"), ("25", "25"), ("30", "30"), ("60", "60")]),
       sel("to", "Save as", "mp4", [c for c in CONT_OPTS if c[0] in ("mp4", "webm", "mkv", "mov")]), sel("quality", "Quality", "medium", Q_OPTS)],
      xkit.files_spec("Video clips (2 to 10, in order)", VIDEO_EXTS, 2, 10, VID_KINDS), "video")
def video_merger_concatenator(p, files_in, limits):
    cont = p["to"]
    with av.workdir() as tmp:
        av.need()
        names = av.stage(tmp, files_in)
        infos = [av.check_video(av.probe(tmp, n)) for n in names]
        if sum(i["duration"] for i in infos) > av.MAX_VIDEO_S:
            raise err("MEDIA_TOO_LONG", f"The clips add up to more than {av.MAX_VIDEO_S // 60} minutes, which is the limit.")
        if p["size"] == "first":
            W, H = even(infos[0]["video"]["width"]), even(infos[0]["video"]["height"])
            if W > 1920 or H > 1920:
                k = 1920 / max(W, H)
                W, H = even(W * k), even(H * k)
        else:
            W, H = (int(x) for x in p["size"].split("x"))
        fps = int(p["fps"])
        parts, labels = [], []
        for i, inf in enumerate(infos):
            parts.append(f"[{i}:v:0]scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps},format=yuv420p[v{i}]")
            if has_audio(inf):
                parts.append(f"[{i}:a:0]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a{i}]")
            else:
                parts.append(f"anullsrc=r=44100:cl=stereo,atrim=duration={inf['duration']:.3f}[a{i}]")
            labels.append(f"[v{i}][a{i}]")
        fc = ";".join(parts) + ";" + "".join(labels) + f"concat=n={len(infos)}:v=1:a=1[v][a]"
        out = f"out{CONT[cont][0]}"
        ins = [x for n in names for x in ("-i", n)]
        vrun([*ins, "-filter_complex", fc, "-map", "[v]", "-map", "[a]", *venc(cont, QUALITY[p["quality"]]), *aenc(cont), *tail(cont), out], tmp)
        total = sum(i["duration"] for i in infos)
        return out_video(p, tmp, files_in, out, cont, "merged", limits, {"clips": len(infos), "width": W, "height": H, "fps": fps, "totalSeconds": round(total, 2)})


# ------------------------------------------------------------------ 5
_RATIOS = {"16:9": (16, 9), "9:16": (9, 16), "1:1": (1, 1), "4:5": (4, 5), "4:3": (4, 3), "3:4": (3, 4), "21:9": (21, 9)}


def plan_resize(w: int, h: int, ratio: str, fit: str, height: int):
    """(filter string, out_w, out_h). Pure maths so it can be tested without ffmpeg."""
    if ratio == "original":
        oh = height if height else h
        ow = w * oh / h
        return f"scale={even(ow)}:{even(oh)}", even(ow), even(oh)
    rw, rh = _RATIOS[ratio]
    R = rw / rh
    if fit == "crop":
        cw, ch = (h * R, h) if w / h > R else (w, w / R)
        cw, ch = even(min(w, cw)), even(min(h, ch))
        oh = height if height else ch
        ow = oh * R
        return f"crop={cw}:{ch},scale={even(ow)}:{even(oh)}", even(ow), even(oh)
    if fit == "stretch":
        oh = height if height else h
        ow = oh * R
        return f"scale={even(ow)}:{even(oh)},setsar=1", even(ow), even(oh)
    cw, ch = (h * R, h) if w / h < R else (w, w / R)
    oh = height if height else even(ch)
    ow = oh * R
    return f"scale={even(ow)}:{even(oh)}:force_original_aspect_ratio=decrease,pad={even(ow)}:{even(oh)}:(ow-iw)/2:(oh-ih)/2:color=@BG@,setsar=1", even(ow), even(oh)


@tool(CAT, "video-resizer-aspect-ratio-cropper", "edit", "Video Resizer & Aspect Ratio Cropper", "ឧបករណ៍ប្តូរទំហំ និងកាត់សមាមាត្រវីដេអូ",
      "Resize a video or change its aspect ratio for YouTube, Reels, TikTok or Instagram by cropping the middle, adding bars, or stretching.",
      "ប្តូរទំហំវីដេអូ ឬប្តូរសមាមាត្រសម្រាប់ YouTube Reels TikTok ឬ Instagram ដោយកាត់ពាក់កណ្តាល បន្ថែមរបារ ឬលាតសន្ធឹង។",
      [sel("ratio", "Aspect ratio", "original", [("original", "Keep the original")] + [(k, k) for k in _RATIOS]), sel("fit", "How to fit", "crop", [("crop", "Crop the edges (fills the frame)"), ("pad", "Add bars (keeps everything)"), ("stretch", "Stretch (distorts)")]),
       sel("height", "Output height", "720", [("0", "Keep original")] + [(k, f"{k}p") for k in ("1080", "720", "480", "360", "240")]), text("bar_color", "Bar colour (for bars)", "#000000", "#000000", "#000000"), sel("quality", "Quality", "medium", Q_OPTS)], VFILE, "video")
def video_resizer_aspect_ratio_cropper(p, files_in, limits):
    r, g, b = hex6(p["bar_color"], "Bar colour")
    cont = same_container(files_in[0][0], files_in[0][1])
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        v = info["video"]
        w, h = int(v["width"]), int(v["height"])
        flt, ow, oh = plan_resize(w, h, p["ratio"], p["fit"], int(p["height"]))
        if ow > av.MAX_W or oh > av.MAX_H or ow < 16 or oh < 16:
            raise err("INVALID_SIZE", f"The result would be {ow} x {oh}. Sizes must be between 16 and {av.MAX_W} pixels.")
        flt = flt.replace("@BG@", f"0x{r:02x}{g:02x}{b:02x}")
        out = f"out{CONT[cont][0]}"
        vrun(["-i", src, "-map", "0:v:0", "-map", "0:a:0?", "-vf", flt, *venc(cont, QUALITY[p["quality"]]), "-c:a", "copy", *tail(cont), out], tmp)
        return out_video(p, tmp, files_in, out, cont, f"{ow}x{oh}", limits, {"fromWidth": w, "fromHeight": h, "width": ow, "height": oh, "ratio": p["ratio"], "fit": p["fit"]})


# ------------------------------------------------------------------ 6
@tool(CAT, "video-to-audio-extractor", "convert", "Video to Audio Extractor", "ឧបករណ៍ទាញយកសំឡេងពីវីដេអូ",
      "Pull the sound out of a video and save it as MP3, WAV, FLAC, OGG, OPUS or M4A.",
      "ទាញយកសំឡេងពីវីដេអូ ហើយរក្សាទុកជា MP3 WAV FLAC OGG OPUS ឬ M4A។",
      [sel("to", "Save as", "mp3", [("mp3", "MP3"), ("wav", "WAV (lossless)"), ("flac", "FLAC (lossless)"), ("ogg", "OGG Vorbis"), ("opus", "OPUS"), ("m4a", "M4A (AAC)")]), sel("bitrate", "Bitrate (lossy formats)", "192", [(str(k), f"{k} kbps") for k in (64, 96, 128, 160, 192, 256, 320)])], VFILE, "audio")
def video_to_audio_extractor(p, files_in, limits):
    fmt = p["to"]
    with av.workdir() as tmp:
        av.need()
        (src,) = av.stage(tmp, files_in)
        info = av.probe(tmp, src)
        if info["duration"] and info["duration"] > av.MAX_VIDEO_S:
            raise err("MEDIA_TOO_LONG", f"The video is {info['duration'] / 60:.1f} minutes long. The limit is {av.MAX_VIDEO_S // 60} minutes.")
        if not info["audio"]:
            raise err("NO_AUDIO", "This video has no audio track.")
        out = f"out{AFMT[fmt][0]}"
        enc = list(AFMT[fmt][2]) + (["-b:a", f"{int(p['bitrate'])}k"] if fmt in ("mp3", "ogg", "opus", "m4a") else [])
        if fmt == "ogg":
            enc += ["-ar", "44100"]
        if fmt == "opus":
            enc += ["-ar", "48000"]
        vrun(["-i", src, "-vn", "-map", "0:a:0", *enc, out], tmp, av.FFMPEG_TIMEOUT)
        data = av.read(tmp, out, limits)
        return binary(p, data, f"{stem_of(files_in)}{AFMT[fmt][0]}", AFMT[fmt][1], limits, {"format": fmt, "bytes": len(data), "durationSeconds": round(info["duration"] or 0, 2)})


# ------------------------------------------------------------------ 7
@tool(CAT, "video-mute-remove-audio", "edit", "Video Mute & Remove Audio", "ឧបករណ៍បិទសំឡេង និងលុបសំឡេងវីដេអូ",
      "Remove the sound from a video without touching the picture. The video is copied as it is, so it is fast and loses no quality.",
      "លុបសំឡេងចេញពីវីដេអូដោយមិនប៉ះពាល់រូបភាព។ វីដេអូត្រូវបានចម្លងដូចដើម ដូច្នេះលឿន និងមិនបាត់បង់គុណភាព។",
      [boolean("keep_subtitles", "Keep subtitle tracks if the file has them", False)], VFILE, "video")
def video_mute_remove_audio(p, files_in, limits):
    cont = same_container(files_in[0][0], files_in[0][1])
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        n_audio = sum(1 for s in info["streams"] if s.get("codec_type") == "audio")
        if not n_audio:
            raise err("NO_AUDIO", "This video already has no audio track.")
        out = f"out{CONT[cont][0]}"
        mp = ["-map", "0:v:0"] + (["-map", "0:s?"] if p["keep_subtitles"] and cont in ("mkv", "mov", "mp4") else [])
        vrun(["-i", src, *mp, "-c", "copy", "-an", *tail(cont), out], tmp)
        return out_video(p, tmp, files_in, out, cont, "muted", limits, {"audioTracksRemoved": n_audio})


# ------------------------------------------------------------------ 8
def _split_va(tmp, names):
    """(video_name, video_info, audio_name, audio_info) from two uploads in any order."""
    infos = [av.probe(tmp, n) for n in names]
    vi = [i for i, f in enumerate(infos) if f["video"]]
    if len(vi) != 1:
        raise err("NEEDS_VIDEO_AND_AUDIO", "Upload exactly one video and one audio file.")
    ai = 1 - vi[0]
    av.check_video(infos[vi[0]])
    av.check_audio(infos[ai])
    return names[vi[0]], infos[vi[0]], names[ai], infos[ai]


@tool(CAT, "video-replace-add-audio-track", "edit", "Video Replace or Add Audio Track", "ឧបករណ៍ជំនួស ឬបន្ថែមសំឡេងលើវីដេអូ",
      "Put a new sound on a video: replace the original audio, or mix a music or voice file with it. Upload one video and one audio file.",
      "ដាក់សំឡេងថ្មីលើវីដេអូ៖ ជំនួសសំឡេងដើម ឬលាយឯកសារតន្ត្រី ឬសំឡេងនិយាយជាមួយវា។ ផ្ទុកឡើងវីដេអូមួយ និងឯកសារសំឡេងមួយ។",
      [sel("mode", "What to do", "replace", [("replace", "Replace the original audio"), ("mix", "Mix with the original audio")]), num("new_volume", "New audio volume (%)", 100, 0, 300), num("orig_volume", "Original audio volume (% when mixing)", 100, 0, 300),
       sel("fit", "If the lengths differ", "video", [("video", "End with the video (pad or cut the audio)"), ("shortest", "End with the shorter of the two")])],
      xkit.files_spec("One video and one audio file", VIDEO_EXTS + AUD_EXTS, 2, 2, VID_KINDS + AUD_KINDS), "video")
def video_replace_add_audio_track(p, files_in, limits):
    with av.workdir() as tmp:
        av.need()
        names = av.stage(tmp, files_in)
        vname, vinfo, aname, ainfo = _split_va(tmp, names)
        vi = names.index(vname)
        cont = same_container(files_in[vi][0], files_in[vi][1])
        nv = float(p["new_volume"]) / 100
        if p["mode"] == "mix" and has_audio(vinfo):
            fc = f"[0:a:0]volume={float(p['orig_volume']) / 100:.3f}[o];[1:a:0]volume={nv:.3f}[n];[o][n]amix=inputs=2:duration={'first' if p['fit'] == 'video' else 'shortest'}:dropout_transition=0[a]"
        else:
            fc = f"[1:a:0]volume={nv:.3f}" + (",apad" if p["fit"] == "video" else "") + "[a]"
        out = f"out{CONT[cont][0]}"
        vcopy = ["-c:v", "copy"] if cont != "avi" else ["-c:v", "copy"]
        vrun(["-i", vname, "-i", aname, "-filter_complex", fc, "-map", "0:v:0", "-map", "[a]", *vcopy, *aenc(cont), "-shortest", *tail(cont), out], tmp)
        o = av.probe(tmp, out)
        return out_video(p, tmp, [files_in[vi]], out, cont, "audio", limits, {"mode": p["mode"] if has_audio(vinfo) else "add", "videoSeconds": round(vinfo["duration"], 2), "audioSeconds": round(ainfo["duration"], 2), "resultSeconds": round(o["duration"] or 0, 2)})


# ------------------------------------------------------------------ 9
@tool(CAT, "video-to-gif-converter", "export", "Video to GIF Converter", "ឧបករណ៍បំលែងវីដេអូទៅ GIF",
      "Turn a part of a video into an animated GIF with a good colour palette. Choose where to start, how long, the frame rate and the width.",
      "បំលែងផ្នែកមួយនៃវីដេអូទៅជា GIF មានចលនាដែលមានក្រដាសពណ៌ល្អ។ ជ្រើសកន្លែងចាប់ផ្តើម រយៈពេល ល្បឿនស៊ុម និងទទឹង។",
      [text("start", "Start time (e.g. 0:05)", "0:00", "0:05", "0:00"), num("duration", "Length (seconds, up to 30)", 5.0, 0.5, 30), num("fps", "Frames per second", 12, 1, 30), num("width", "Width (pixels)", 480, 64, 1080), boolean("loop", "Loop forever", True), sel("dither", "Dithering", "bayer", [("bayer", "Bayer (smaller file)"), ("sierra2_4a", "Sierra (smoother)"), ("none", "None")])], VFILE, "image")
def video_to_gif_converter(p, files_in, limits):
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        s = av.parse_ts(p["start"]) or 0.0
        if s >= info["duration"]:
            raise err("INVALID_RANGE", f"The start time is after the end of the video ({av.fmt_ts(info['duration'])}).")
        length = min(float(p["duration"]), info["duration"] - s)
        fps, w = int(p["fps"]), int(p["width"])
        if fps * length > 450:
            raise err("TOO_MANY_FRAMES", f"{fps} fps for {length:g} s is {int(fps * length)} frames. The limit is 450. Lower the frame rate or the length.")
        w = min(w, int(info["video"]["width"]))
        dith = p["dither"] if p["dither"] == "none" else f"{p['dither']}:bayer_scale=5" if p["dither"] == "bayer" else p["dither"]
        fc = f"[0:v]fps={fps},scale={w}:-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[pal];[b][pal]paletteuse=dither={dith}"
        vrun(["-ss", av.sec_arg(s), "-t", av.sec_arg(length), "-i", src, "-filter_complex", fc, "-an", "-loop", "0" if p["loop"] else "-1", "out.gif"], tmp)
        data = av.read(tmp, "out.gif", limits)
        return binary(p, data, f"{stem_of(files_in)}.gif", "image/gif", limits, {"bytes": len(data), "frames": int(round(fps * length)), "fps": fps, "width": w, "lengthSeconds": round(length, 2)})


# ------------------------------------------------------------------ 10
@tool(CAT, "video-frame-thumbnail-extractor", "export", "Video Frame & Thumbnail Extractor", "ឧបករណ៍ទាញស៊ុម និងរូបតូចពីវីដេអូ",
      "Save one frame at a chosen time, a frame every few seconds, or a set number of evenly spaced frames as PNG or JPG images (several are zipped).",
      "រក្សាទុកស៊ុមមួយនៅពេលដែលបានជ្រើស ស៊ុមរាល់ប៉ុន្មានវិនាទី ឬចំនួនស៊ុមស្មើគ្នាជារូប PNG ឬ JPG (ច្រើនត្រូវបាន zip)។",
      [sel("mode", "What to extract", "single", [("single", "One frame at a time"), ("interval", "A frame every N seconds"), ("count", "N evenly spaced frames")]), text("time", "Time (for one frame, e.g. 0:03)", "0:01", "0:03", "0:00"), num("interval", "Every N seconds", 5.0, 0.2, 600), num("count", "Number of frames", 8, 2, 60),
       sel("format", "Image format", "jpg", [("jpg", "JPG"), ("png", "PNG")]), sel("width", "Width", "0", [("0", "Original")] + [(str(k), f"{k} px") for k in (1920, 1280, 640, 320)])], VFILE, "image|zip")
def video_frame_thumbnail_extractor(p, files_in, limits):
    ext = p["format"]
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        dur = info["duration"]
        if p["mode"] == "single":
            times = [av.parse_ts(p["time"]) or 0.0]
            if times[0] >= dur:
                raise err("INVALID_RANGE", f"That time is after the end of the video ({av.fmt_ts(dur)}).")
        elif p["mode"] == "interval":
            step = float(p["interval"])
            times = [i * step for i in range(int(dur // step) + 1) if i * step < dur]
        else:
            n = int(p["count"])
            times = [dur * (i + 0.5) / n for i in range(n)]
        if len(times) > 60:
            raise err("TOO_MANY_FRAMES", f"That would make {len(times)} images. The limit is 60. Use a longer interval.")
        sc = vf(f"scale={int(p['width'])}:-2") if int(p["width"]) and int(p["width"]) < int(info["video"]["width"]) else []
        members = []
        for i, t in enumerate(times, 1):
            o = f"f{i}.{ext}"
            vrun(["-ss", av.sec_arg(t), "-i", src, "-map", "0:v:0", "-frames:v", "1", *sc, *(["-q:v", "2"] if ext == "jpg" else []), o], tmp, av.FFMPEG_TIMEOUT)
            members.append((f"{stem_of(files_in)}-{i:02d}-{av.fmt_ts(t).replace(':', '-')}.{ext}", av.read(tmp, o)))
        mime = "image/jpeg" if ext == "jpg" else "image/png"
        if len(members) == 1:
            return binary(p, members[0][1], f"{stem_of(files_in)}-frame.{ext}", mime, limits, {"frames": 1, "atSeconds": round(times[0], 3)})
        z = zip_bytes(members)
        return binary(p, z, f"{stem_of(files_in)}-frames.zip", "application/zip", limits, {"frames": len(members), "bytes": len(z)})


# ------------------------------------------------------------------ 11
@tool(CAT, "video-speed-changer", "edit", "Video Speed Changer", "ឧបករណ៍ប្តូរល្បឿនវីដេអូ",
      "Make a video faster (time-lapse) or slower (slow motion) from 0.25x to 4x. The sound can follow the speed, or be removed.",
      "ធ្វើឱ្យវីដេអូលឿនជាង (time-lapse) ឬយឺតជាង (slow motion) ពី 0.25x ដល់ 4x។ សំឡេងអាចតាមល្បឿន ឬត្រូវបានដកចេញ។",
      [num("speed", "Speed (0.5 = half, 2 = double)", 2.0, 0.25, 4.0), sel("audio", "Audio", "keep", [("keep", "Keep the sound, matching the speed"), ("mute", "Remove the sound")]), sel("quality", "Quality", "medium", Q_OPTS)], VFILE, "video")
def video_speed_changer(p, files_in, limits):
    from .audio_tools import atempo_chain
    cont = same_container(files_in[0][0], files_in[0][1])
    s = float(p["speed"])
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        if info["duration"] / s > 1800:
            raise err("OUTPUT_TOO_LONG", f"The result would be {info['duration'] / s / 60:.0f} minutes long. The limit is 30 minutes. Trim the video first or use a faster speed.")
        keep = has_audio(info) and p["audio"] == "keep"
        out = f"out{CONT[cont][0]}"
        fps = min(_fps(info), 60.0)
        args = ["-i", src, "-map", "0:v:0", *vf(f"setpts=PTS/{s:.5f}", f"fps={fps:g}"), *venc(cont, QUALITY[p["quality"]])]
        args += ["-map", "0:a:0", "-af", atempo_chain(s), *aenc(cont)] if keep else ["-an"]
        vrun([*args, *tail(cont), out], tmp)
        o = av.probe(tmp, out)
        return out_video(p, tmp, files_in, out, cont, f"{s:g}x", limits, {"speed": s, "beforeSeconds": round(info["duration"], 2), "afterSeconds": round(o["duration"] or 0, 2), "audio": "kept" if keep else "none"})


# ------------------------------------------------------------------ 12
_ROT = {"90cw": ["transpose=1"], "90ccw": ["transpose=2"], "180": ["hflip", "vflip"], "0": []}
_FLIP = {"none": [], "h": ["hflip"], "v": ["vflip"], "both": ["hflip", "vflip"]}


@tool(CAT, "video-rotate-flip-editor", "edit", "Video Rotate & Flip Editor", "ឧបករណ៍បង្វិល និងត្រឡប់វីដេអូ",
      "Rotate a video by 90 or 180 degrees and mirror it horizontally or vertically. Useful for phone videos that play sideways or upside down.",
      "បង្វិលវីដេអូ 90 ឬ 180 ដឺក្រេ ហើយត្រឡប់ជាកញ្ចក់ផ្តេក ឬបញ្ឈរ។ មានប្រយោជន៍សម្រាប់វីដេអូទូរស័ព្ទដែលលេងផ្អៀង ឬក្រឡាប់។",
      [sel("rotate", "Rotate", "90cw", [("0", "Do not rotate"), ("90cw", "90° clockwise"), ("90ccw", "90° counter-clockwise"), ("180", "180°")]), sel("flip", "Mirror", "none", [("none", "None"), ("h", "Left-right (horizontal)"), ("v", "Top-bottom (vertical)"), ("both", "Both")]), sel("quality", "Quality", "high", Q_OPTS)], VFILE, "video")
def video_rotate_flip_editor(p, files_in, limits):
    cont = same_container(files_in[0][0], files_in[0][1])
    steps = _ROT[p["rotate"]] + _FLIP[p["flip"]]
    if not steps:
        raise err("NOTHING_TO_DO", "Choose a rotation or a mirror option.")
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        out = f"out{CONT[cont][0]}"
        vrun(["-i", src, "-map", "0:v:0", "-map", "0:a:0?", "-vf", ",".join(steps), "-metadata:s:v", "rotate=0", *venc(cont, QUALITY[p["quality"]]), "-c:a", "copy", *tail(cont), out], tmp)
        o = av.probe(tmp, out)["video"]
        return out_video(p, tmp, files_in, out, cont, "rotated", limits, {"fromWidth": int(info["video"]["width"]), "fromHeight": int(info["video"]["height"]), "width": int(o["width"]), "height": int(o["height"]), "steps": ", ".join(steps)})


# ------------------------------------------------------------------ 13
def _font(px: int):
    from PIL import ImageFont
    for path in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf", "DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(path, px)
        except OSError:
            continue
    try:
        return ImageFont.load_default(size=px)
    except TypeError:
        return ImageFont.load_default()


def render_text_mark(txt: str, color: tuple, target_w: int, opacity: float, shadow: bool):
    """RGBA PIL image of the text, scaled to target_w wide, with opacity applied to its alpha."""
    from PIL import Image, ImageDraw
    f = _font(120)
    probe = ImageDraw.Draw(Image.new("RGBA", (4, 4)))
    l, t, r, b = probe.textbbox((0, 0), txt, font=f)
    pad = 12
    im = Image.new("RGBA", (r - l + 2 * pad + 6, b - t + 2 * pad + 6), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if shadow:
        d.text((pad - l + 5, pad - t + 5), txt, font=f, fill=(0, 0, 0, 170))
    d.text((pad - l, pad - t), txt, font=f, fill=(*color, 255))
    k = max(8, target_w) / im.width
    im = im.resize((max(8, int(im.width * k)), max(8, int(im.height * k))), Image.LANCZOS)
    return fade_alpha(im, opacity)


def fade_alpha(im, opacity: float):
    from PIL import Image
    a = im.getchannel("A").point(lambda v: int(v * opacity))
    out = im.copy()
    out.putalpha(a)
    return out


_POS = {"tl": "{m}:{m}", "tr": "W-w-{m}:{m}", "bl": "{m}:H-h-{m}", "br": "W-w-{m}:H-h-{m}", "center": "(W-w)/2:(H-h)/2"}


@tool(CAT, "video-watermark-text-overlay", "edit", "Video Watermark & Text Overlay", "ឧបករណ៍ដាក់ស្លាកទឹក និងអត្ថបទលើវីដេអូ",
      "Stamp your text or a PNG logo on a video in any corner or the centre, with size, colour and see-through control. Upload the video, and optionally a logo.",
      "ដាក់អត្ថបទ ឬឡូហ្គោ PNG លើវីដេអូនៅជ្រុងណាមួយ ឬកណ្តាល ជាមួយការគ្រប់គ្រងទំហំ ពណ៌ និងភាពថ្លា។ ផ្ទុកឡើងវីដេអូ និងឡូហ្គោបើចង់។",
      [text("text", "Watermark text (empty if you upload a logo)", "© My Channel", "© My Channel", "© ShadowTools"), sel("position", "Position", "br", [("br", "Bottom right"), ("bl", "Bottom left"), ("tr", "Top right"), ("tl", "Top left"), ("center", "Centre")]), num("size", "Size (% of the video width)", 20, 3, 80),
       num("opacity", "Opacity (%)", 80, 10, 100), num("margin", "Margin from the edge (pixels)", 20, 0, 400), text("color", "Text colour", "#ffffff", "#ffffff", "#ffffff"), boolean("shadow", "Add a soft shadow to the text", True), sel("quality", "Quality", "medium", Q_OPTS)],
      xkit.files_spec("Video, plus an optional PNG logo", VIDEO_EXTS + [".png"], 1, 2, VID_KINDS + ("png",)), "video")
def video_watermark_text_overlay(p, files_in, limits):
    from PIL import Image
    for nm, data in files_in:
        if xkit.sniff(data) == "png" and not nm.lower().endswith(".png"):
            raise err("INVALID_FILE", f"{nm} is a PNG image, not a video. Rename it to .png to use it as a logo.")
    vids = [f for f in files_in if xkit.sniff(f[1]) != "png"]
    logos = [f for f in files_in if xkit.sniff(f[1]) == "png"]
    if len(vids) != 1:
        raise err("NEEDS_ONE_VIDEO", "Upload exactly one video (and optionally one PNG logo).")
    txt = (p["text"] or "").strip()
    if not logos and not txt:
        raise err("NEEDS_TEXT_OR_LOGO", "Enter some text or upload a PNG logo.")
    if len(txt) > 80:
        raise err("TEXT_TOO_LONG", "The text can be up to 80 characters.")
    color = hex6(p["color"], "Text colour")
    cont = same_container(vids[0][0], vids[0][1])
    with av.workdir() as tmp:
        src, info = open_video(tmp, [vids[0]])
        W, H = int(info["video"]["width"]), int(info["video"]["height"])
        m = int(p["margin"])
        target = int(min(W * p["size"] / 100, W - 2 * m if W > 2 * m + 16 else W))
        op = p["opacity"] / 100
        if logos:
            try:
                lg = Image.open(io.BytesIO(logos[0][1]))
                lg.load()
            except Exception:
                raise err("INVALID_FILE", "The logo is not a valid PNG image.") from None
            if lg.width * lg.height > 25_000_000:
                raise err("IMAGE_TOO_LARGE", "The logo image is too large.")
            lg = lg.convert("RGBA")
            k = max(8, target) / lg.width
            mark = fade_alpha(lg.resize((max(8, int(lg.width * k)), max(8, int(lg.height * k))), Image.LANCZOS), op)
        else:
            mark = render_text_mark(txt, color, target, op, p["shadow"])
        if mark.height >= H or mark.width >= W + 1:
            raise err("WATERMARK_TOO_BIG", "The watermark is larger than the video. Lower the size.")
        mark.save(f"{tmp}/wm.png")
        out = f"out{CONT[cont][0]}"
        # The mark is read once as a single still frame; overlay's eof_action=repeat keeps it on every frame and the
        # output ends with the main video. (An infinite "-loop 1" image input cut by shortest=1 can end with no
        # packets at all under the ffmpeg 7 scheduler: "Nothing was written into output file".)
        fc = f"[0:v][1:v]overlay={_POS[p['position']].format(m=m)}:eof_action=repeat[v]"
        vrun(["-i", src, "-i", "wm.png", "-filter_complex", fc, "-map", "[v]", "-map", "0:a:0?", *venc(cont, QUALITY[p["quality"]]), "-c:a", "copy", *tail(cont), out], tmp)
        return out_video(p, tmp, vids, out, cont, "watermarked", limits, {"position": p["position"], "markWidth": mark.width, "markHeight": mark.height, "kind": "logo" if logos else "text"})


# ------------------------------------------------------------------ 14
_LOC = re.compile(r"(location|gps|geo|latitude|longitude)", re.I)


def _stream_row(s: dict) -> dict:
    t = s.get("codec_type", "?")
    row = {"#": s.get("index"), "type": t, "codec": s.get("codec_name", "?")}
    if t == "video":
        row["details"] = f"{s.get('width')}x{s.get('height')} {s.get('pix_fmt', '')} {av.fps_of(s):.2f} fps".strip()
    elif t == "audio":
        row["details"] = f"{s.get('channels')} ch, {int(float(s.get('sample_rate') or 0))} Hz"
    else:
        row["details"] = (s.get("tags") or {}).get("language", "")
    br = s.get("bit_rate")
    row["bitrate kbps"] = f"{int(br) / 1000:.0f}" if br and str(br).isdigit() else ""
    return row


@tool(CAT, "video-metadata-inspector-stripper", "export", "Video Metadata Inspector & Stripper", "ឧបករណ៍ពិនិត្យ និងលុបទិន្នន័យមេតាវីដេអូ",
      "See the codecs, size, frame rate, length and hidden tags (such as GPS location) of a video, or remove all the metadata without re-encoding the picture.",
      "មើលកូឌិក ទំហំ ល្បឿនស៊ុម រយៈពេល និង tag លាក់ (ដូចជាទីតាំង GPS) នៃវីដេអូ ឬលុបមេតាទាំងអស់ដោយមិនអ៊ិនកូដរូបភាពឡើងវិញ។",
      [sel("mode", "What to do", "inspect", [("inspect", "Inspect (show details)"), ("strip", "Strip all metadata (download a clean copy)")])], VFILE, "json|video")
def video_metadata_inspector_stripper(p, files_in, limits):
    cont = same_container(files_in[0][0], files_in[0][1])
    with av.workdir() as tmp:
        av.need()
        (src,) = av.stage(tmp, files_in)
        info = av.probe(tmp, src)
        if not info["video"] and not info["audio"]:
            raise err("INVALID_MEDIA", "The file has no video or audio stream.")
        if info["duration"] and info["duration"] > av.MAX_VIDEO_S * 3:
            raise err("MEDIA_TOO_LONG", "The video is too long for this tool.")
        tags = info["tags"]
        for s in info["streams"]:
            for k, v in (s.get("tags") or {}).items():
                if str(k).lower() not in ("language", "handler_name", "vendor_id", "encoder") and str(k).lower() not in tags:
                    tags[f"stream{s.get('index')}.{str(k).lower()}"] = str(v)
        loc = [k for k in tags if _LOC.search(k)]
        if p["mode"] == "inspect":
            v, a = info["video"] or {}, info["audio"] or {}
            data = {"answer": f"{info['format_long'] or info['format']}, {av.fmt_ts(info['duration'] or 0)}, {len(tags)} metadata tag(s)" + (", contains a location" if loc else ""),
                    "container": info["format"], "durationSeconds": round(info["duration"] or 0, 3), "fileBytes": len(files_in[0][1]), "overallBitrateKbps": round(info["bit_rate"] / 1000, 1) if info["bit_rate"] else "",
                    "width": int(v.get("width") or 0), "height": int(v.get("height") or 0), "fps": round(av.fps_of(v), 3) if v else 0, "videoCodec": v.get("codec_name", ""), "pixelFormat": v.get("pix_fmt", ""), "videoProfile": v.get("profile", ""), "rotationDegrees": _rot(info) if v else 0,
                    "audioCodec": a.get("codec_name", ""), "audioChannels": int(a.get("channels") or 0), "audioSampleRate": int(float(a.get("sample_rate") or 0)), "streams": info["stream_count"], "hasLocationTag": bool(loc),
                    "tags": [{"tag": k, "value": val[:200]} for k, val in sorted(tags.items())], "streamList": [_stream_row(s) for s in info["streams"]]}
            return rep(p, data, limits)
        out = f"out{CONT[cont][0]}"
        vrun(["-i", src, "-map", "0:v:0?", "-map", "0:a?", "-map_metadata", "-1", "-map_chapters", "-1", "-c", "copy", "-fflags", "+bitexact", "-flags:v", "+bitexact", "-flags:a", "+bitexact", *tail(cont), out], tmp)
        after = av.probe(tmp, out)["tags"]
        removed = sorted(k for k in tags if k not in after)
        return out_video(p, tmp, files_in, out, cont, "clean", limits, {"removedTags": len(removed), "removed": ", ".join(removed[:20]), "hadLocation": bool(loc), "tagsLeft": len(after)})


# ================================================================== top-up: tools 15-25
def _simple(p, files_in, limits, suffix, vfilters, meta=None, afilters=None, pre=()):
    """One-video, same-container re-encode with a video filter chain (audio copied unless it needs a filter)."""
    cont = same_container(files_in[0][0], files_in[0][1])
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        f = vfilters(info) if callable(vfilters) else vfilters
        out = f"out{CONT[cont][0]}"
        aud = ["-af", afilters(info), *aenc(cont)] if (afilters and has_audio(info)) else ["-c:a", "copy"] if cont != "webm" else [*aenc(cont)]
        vrun([*pre, "-i", src, "-map", "0:v:0", "-map", "0:a:0?", "-vf", f, *venc(cont, QUALITY[p["quality"]]), *aud, *tail(cont), out], tmp)
        return out_video(p, tmp, files_in, out, cont, suffix, limits, {**(meta or {}), "durationSeconds": round(info["duration"], 2)})


@tool(CAT, "video-crop-dimensions", "edit", "Video Crop by Dimensions", "ឧបករណ៍កាត់វីដេអូតាមទំហំ",
      "Cut a rectangle out of a video by giving the left, top, width and height in pixels.",
      "កាត់ចតុកោណកែងចេញពីវីដេអូដោយបញ្ចូលចម្ងាយឆ្វេង ខាងលើ ទទឹង និងកម្ពស់ជាភីកសែល។",
      [num("x", "Left edge (px)", 0, 0, 8192), num("y", "Top edge (px)", 0, 0, 8192), num("width", "Width (px)", 160, 16, 8192), num("height", "Height (px)", 120, 16, 8192), sel("quality", "Quality", "high", Q_OPTS)], VFILE, "video")
def video_crop_dimensions(p, files_in, limits):
    box = {}

    def f(info):
        W, H = int(info["video"]["width"]), int(info["video"]["height"])
        x, y = p["x"], p["y"]
        w, h = p["width"] // 2 * 2, p["height"] // 2 * 2
        if x + w > W or y + h > H:
            raise err("CROP_OUT_OF_BOUNDS", f"The crop ({w} x {h} at {x},{y}) goes outside the {W} x {H} video.")
        box.update(x=x, y=y, width=w, height=h, fromWidth=W, fromHeight=H)
        return f"crop={w}:{h}:{x}:{y},setsar=1"
    return _simple(p, files_in, limits, "cropped", f, box)


@tool(CAT, "video-loop-boomerang-maker", "edit", "Video Loop & Boomerang Maker", "ឧបករណ៍ធ្វើវីដេអូវិលជុំ និង Boomerang",
      "Repeat a clip several times, or make a boomerang that plays forward then backward. Boomerang clips can be up to 15 seconds and have no sound.",
      "ធ្វើឱ្យឈុតវីដេអូលេងម្តងហើយម្តងទៀត ឬធ្វើ boomerang ដែលលេងទៅមុខរួចថយក្រោយ។ boomerang អាចវែងដល់ 15 វិនាទី ហើយគ្មានសំឡេង។",
      [sel("mode", "Effect", "loop", [("loop", "Loop (repeat)"), ("boomerang", "Boomerang (forward then backward)")]), num("times", "Times to play (2 to 20)", 3, 2, 20), sel("quality", "Quality", "medium", Q_OPTS)], VFILE, "video")
def video_loop_boomerang_maker(p, files_in, limits):
    cont = same_container(files_in[0][0], files_in[0][1])
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        dur, n = info["duration"], int(p["times"])
        v = info["video"]
        out = f"out{CONT[cont][0]}"
        if p["mode"] == "loop":
            if dur * n > 600:
                raise err("LOOP_TOO_LONG", f"{n} loops of {dur:.0f} s would be {dur * n / 60:.0f} minutes. The limit is 10 minutes.")
            vrun(["-stream_loop", str(n - 1), "-i", src, "-map", "0:v:0", "-map", "0:a:0?", *venc(cont, QUALITY[p["quality"]]), *aenc(cont), *tail(cont), out], tmp)
            total = dur * n
        else:
            if dur > 15:
                raise err("CLIP_TOO_LONG", f"Boomerang clips can be up to 15 seconds. This one is {dur:.0f} s. Trim it first.")
            if dur * 2 * n > 300:
                raise err("LOOP_TOO_LONG", "The result would be longer than 5 minutes. Use fewer plays.")
            fc = "[0:v]split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0,loop=loop=" + str(n - 1) + ":size=" + str(int(dur * (_fps(info) + 1) * 2) + 4) + ":start=0[o]"
            vrun(["-i", src, "-filter_complex", fc, "-map", "[o]", *venc(cont, QUALITY[p["quality"]]), "-an", *tail(cont), out], tmp)
            total = dur * 2 * n
        return out_video(p, tmp, files_in, out, cont, p["mode"], limits, {"mode": p["mode"], "times": n, "sourceSeconds": round(dur, 2), "expectedSeconds": round(total, 2), "width": int(v["width"]), "height": int(v["height"])})


@tool(CAT, "video-reverse-clip", "edit", "Reverse Video Clip", "ឧបករណ៍លេងវីដេអូថយក្រោយ",
      "Play a short video backward, with the sound reversed too if you wish. Clips can be up to 60 seconds and a limited size because the whole clip is held in memory.",
      "លេងវីដេអូខ្លីថយក្រោយ ហើយអាចត្រឡប់សំឡេងផងដែរ។ ឈុតអាចវែងដល់ 60 វិនាទី ហើយមានទំហំកំណត់ ព្រោះត្រូវផ្ទុកឈុតទាំងមូលក្នុងអង្គចងចាំ។",
      [boolean("audio", "Reverse the sound too (off = remove sound)", True), sel("quality", "Quality", "medium", Q_OPTS)], VFILE, "video")
def video_reverse_clip(p, files_in, limits):
    cont = same_container(files_in[0][0], files_in[0][1])
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        v = info["video"]
        dur = info["duration"]
        raw = int(v["width"]) * int(v["height"]) * 1.5 * _fps(info) * dur
        if dur > 60 or raw > 700e6:
            raise err("CLIP_TOO_LARGE", "Reversing needs the whole clip in memory. Use a clip up to 60 seconds, and a smaller size or a shorter clip for large videos.")
        out = f"out{CONT[cont][0]}"
        keep = p["audio"] and has_audio(info)
        a = ["-map", "0:a:0", "-af", "areverse", *aenc(cont)] if keep else ["-an"]
        vrun(["-i", src, "-map", "0:v:0", *a, "-vf", "reverse", *venc(cont, QUALITY[p["quality"]]), *tail(cont), out], tmp)
        return out_video(p, tmp, files_in, out, cont, "reversed", limits, {"durationSeconds": round(dur, 2), "audioReversed": bool(keep)})


@tool(CAT, "video-fade-in-out-editor", "edit", "Video Fade In & Out Editor", "ឧបករណ៍បន្ថែម Fade-in និង Fade-out លើវីដេអូ",
      "Fade a video in from black (or white) at the start and out at the end, and fade the sound to match.",
      "បន្ថយពណ៌ចូលពីខ្មៅ (ឬស) នៅដើម និងចេញនៅចុងវីដេអូ ព្រមទាំង fade សំឡេងតាមនោះ។",
      [num("fade_in", "Fade in (seconds)", 1.0, 0, 30), num("fade_out", "Fade out (seconds)", 1.0, 0, 30), sel("color", "Fade colour", "black", [("black", "Black"), ("white", "White")]), boolean("audio", "Fade the sound too", True), sel("quality", "Quality", "medium", Q_OPTS)], VFILE, "video")
def video_fade_in_out_editor(p, files_in, limits):
    fi, fo = p["fade_in"], p["fade_out"]
    if fi <= 0 and fo <= 0:
        raise err("NO_FADE", "Set a fade-in or a fade-out above 0 seconds.")
    cont = same_container(files_in[0][0], files_in[0][1])
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        dur = info["duration"]
        if fi + fo > dur + 1e-6:
            raise err("FADE_TOO_LONG", f"The fades ({fi + fo:g} s together) are longer than the video ({dur:.2f} s).")
        vf, af = [], []
        if fi > 0:
            vf.append(f"fade=t=in:st=0:d={fi:g}:color={p['color']}")
            af.append(f"afade=t=in:st=0:d={fi:g}")
        if fo > 0:
            vf.append(f"fade=t=out:st={dur - fo:.3f}:d={fo:g}:color={p['color']}")
            af.append(f"afade=t=out:st={dur - fo:.3f}:d={fo:g}")
        out = f"out{CONT[cont][0]}"
        a = ["-af", ",".join(af), *aenc(cont)] if (p["audio"] and has_audio(info)) else (["-c:a", "copy"] if cont != "webm" else aenc(cont))
        vrun(["-i", src, "-map", "0:v:0", "-map", "0:a:0?", "-vf", ",".join(vf), *venc(cont, QUALITY[p["quality"]]), *a, *tail(cont), out], tmp)
        return out_video(p, tmp, files_in, out, cont, "faded", limits, {"fadeInSeconds": fi, "fadeOutSeconds": fo, "color": p["color"]})


@tool(CAT, "video-brightness-contrast-filter", "edit", "Video Brightness, Contrast & Saturation", "ឧបករណ៍កែពន្លឺ កម្រិតពណ៌ និងភាពឆ្អែតពណ៌វីដេអូ",
      "Make a video brighter or darker, raise or lower the contrast, saturation and gamma, all in one pass.",
      "ធ្វើឱ្យវីដេអូភ្លឺ ឬងងឹតជាងមុន ព្រមទាំងកែកម្រិតពណ៌ ភាពឆ្អែតពណ៌ និង gamma ក្នុងពេលតែមួយ។",
      [num("brightness", "Brightness (-100 to 100, 0 = same)", 10, -100, 100), num("contrast", "Contrast (%, 100 = same)", 110, 0, 300), num("saturation", "Saturation (%, 100 = same)", 110, 0, 300), num("gamma", "Gamma (1 = same)", 1.0, 0.1, 5.0), sel("quality", "Quality", "high", Q_OPTS)], VFILE, "video")
def video_brightness_contrast_filter(p, files_in, limits):
    if p["brightness"] == 0 and p["contrast"] == 100 and p["saturation"] == 100 and p["gamma"] == 1:
        raise err("NOTHING_TO_DO", "Change at least one setting from its neutral value.")
    f = f"eq=brightness={p['brightness'] / 100:.3f}:contrast={p['contrast'] / 100:.3f}:saturation={p['saturation'] / 100:.3f}:gamma={p['gamma']:.3f}"
    return _simple(p, files_in, limits, "adjusted", f, {"brightness": p["brightness"], "contrast": p["contrast"], "saturation": p["saturation"], "gamma": p["gamma"]})


_LOOKS = {"grayscale": "hue=s=0", "sepia": "colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131:0", "negative": "negate", "cool": "colorbalance=bs=0.2:bm=0.15:rs=-0.1:rm=-0.1", "warm": "colorbalance=rs=0.2:rm=0.15:bs=-0.15:bm=-0.1", "high-contrast-bw": "hue=s=0,eq=contrast=1.6"}


@tool(CAT, "video-grayscale-sepia-filter", "edit", "Video Grayscale, Sepia & Colour Looks", "ឧបករណ៍ដាក់ស្បែកពណ៌ប្រផេះ សេពៀ និងក្បាច់ពណ៌វីដេអូ",
      "Give a video a black-and-white, sepia, negative, warm or cool look.",
      "ដាក់ក្បាច់ពណ៌ខ្មៅស សេពៀ អវិជ្ជមាន ក្តៅ ឬត្រជាក់លើវីដេអូ។",
      [sel("look", "Look", "sepia", [("grayscale", "Black and white"), ("high-contrast-bw", "High-contrast black and white"), ("sepia", "Sepia (old photo)"), ("negative", "Negative (inverted)"), ("warm", "Warm"), ("cool", "Cool")]), sel("quality", "Quality", "high", Q_OPTS)], VFILE, "video")
def video_grayscale_sepia_filter(p, files_in, limits):
    return _simple(p, files_in, limits, p["look"], _LOOKS[p["look"]], {"look": p["look"]})


@tool(CAT, "video-blur-pixelate-filter", "edit", "Video Blur & Pixelate (Privacy)", "ឧបករណ៍ធ្វើឱ្យវីដេអូព្រិល និង Pixelate (ឯកជនភាព)",
      "Blur or pixelate the whole video, or only a box inside it (for example to hide a face, plate or screen). Box position and size are in percent of the video.",
      "ធ្វើឱ្យវីដេអូទាំងមូលព្រិល ឬ pixelate ឬតែក្នុងប្រអប់មួយ (ឧទាហរណ៍លាក់មុខ ផ្លាកលេខ ឬអេក្រង់)។ ទីតាំង និងទំហំប្រអប់ជាភាគរយនៃវីដេអូ។",
      [sel("effect", "Effect", "pixelate", [("blur", "Blur"), ("pixelate", "Pixelate")]), num("strength", "Strength (1 to 50)", 12, 1, 50), num("x", "Box left (%)", 25, 0, 99), num("y", "Box top (%)", 25, 0, 99), num("width", "Box width (%)", 50, 1, 100), num("height", "Box height (%)", 50, 1, 100), sel("quality", "Quality", "medium", Q_OPTS)], VFILE, "video")
def video_blur_pixelate_filter(p, files_in, limits):
    cont = same_container(files_in[0][0], files_in[0][1])
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        W, H = int(info["video"]["width"]), int(info["video"]["height"])
        x, y = int(W * p["x"] / 100) // 2 * 2, int(H * p["y"] / 100) // 2 * 2
        w, h = max(2, int(W * p["width"] / 100) // 2 * 2), max(2, int(H * p["height"] / 100) // 2 * 2)
        w, h = min(w, W - x) // 2 * 2, min(h, H - y) // 2 * 2
        if w < 2 or h < 2:
            raise err("INVALID_BOX", "The box is outside the video. Lower the left or top position.")
        s = int(p["strength"])
        if p["effect"] == "blur":
            r = max(1, min(s, min(w, h) // 4))
            fx = f"boxblur=luma_radius={r}:luma_power=2:chroma_radius={max(1, r // 2)}"
        else:
            b = max(2, min(s * 2, min(w, h) // 2))
            fx = f"scale=max(2\\,trunc(iw/{b})):max(2\\,trunc(ih/{b})):flags=bilinear,scale={w}:{h}:flags=neighbor"
        whole = x == 0 and y == 0 and w >= W - 1 and h >= H - 1
        out = f"out{CONT[cont][0]}"
        enc = [*venc(cont, QUALITY[p["quality"]]), "-c:a", "copy" if cont != "webm" else "libopus", *tail(cont), out]
        fc = f"[0:v]split[a][b];[b]crop={w}:{h}:{x}:{y},{fx}[c];[a][c]overlay={x}:{y}[o]"
        vrun(["-i", src, "-filter_complex", fc, "-map", "[o]", "-map", "0:a:0?", *enc], tmp)
        return out_video(p, tmp, files_in, out, cont, p["effect"], limits, {"effect": p["effect"], "strength": s, "boxX": x, "boxY": y, "boxWidth": w, "boxHeight": h, "wholeVideo": whole})


@tool(CAT, "video-fps-frame-rate-changer", "edit", "Video Frame Rate (FPS) Changer", "ឧបករណ៍ប្តូរល្បឿនស៊ុមវីដេអូ (FPS)",
      "Change a video to 12, 15, 24, 25, 30, 50 or 60 frames per second, either by dropping or repeating frames or by blending them. The length stays the same.",
      "ប្តូរវីដេអូទៅ 12 15 24 25 30 50 ឬ 60 ស៊ុមក្នុងមួយវិនាទី ដោយលុប ឬធ្វើស៊ុមឡើងវិញ ឬលាយស៊ុម។ រយៈពេលនៅដដែល។",
      [sel("fps", "New frame rate", "30", [(str(x), f"{x} fps") for x in (12, 15, 24, 25, 30, 50, 60)]), sel("method", "Method", "drop", [("drop", "Drop or repeat frames (fast)"), ("blend", "Blend frames (smoother)")]), sel("quality", "Quality", "medium", Q_OPTS)], VFILE, "video")
def video_fps_changer(p, files_in, limits):
    new = int(p["fps"])

    def f(info):
        old = _fps(info)
        if abs(old - new) < 0.01:
            raise err("NOTHING_TO_DO", f"The video is already {old:g} fps.")
        return f"fps={new}" if p["method"] == "drop" else f"framerate=fps={new}:interp_start=0:interp_end=255:scene=100"
    return _simple(p, files_in, limits, f"{new}fps", f, {"newFps": new, "method": p["method"]}, pre=())


def _srt_clean(data: bytes) -> bytes:
    if len(data) > 1_000_000:
        raise err("SUBTITLE_TOO_LARGE", "The subtitle file is larger than 1 MB.")
    try:
        txt = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise err("INVALID_SUBTITLES", "The subtitle file must be saved as UTF-8 text.") from None
    txt = txt.replace("\r\n", "\n").replace("\r", "\n")
    cues = re.findall(r"\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}", txt)
    if not cues:
        raise err("INVALID_SUBTITLES", "No subtitle lines like '00:00:01,000 --> 00:00:03,000' were found. Is this an .srt file?")
    if len(cues) > 5000:
        raise err("INVALID_SUBTITLES", "More than 5000 subtitle lines is not supported.")
    return txt.encode("utf-8")


@tool(CAT, "video-burn-srt-subtitles", "edit", "Burn SRT Subtitles into Video", "ឧបករណ៍បញ្ចូលអក្សររត់ SRT ជាប់ក្នុងវីដេអូ",
      "Burn a subtitle file (.srt, UTF-8) permanently into a video. Choose the text size, colour and position. Upload one video and one .srt file.",
      "បញ្ចូលឯកសារអក្សររត់ (.srt, UTF-8) ជាប់ជាអចិន្ត្រៃយ៍ក្នុងវីដេអូ។ ជ្រើសទំហំ ពណ៌ និងទីតាំងអក្សរ។ ផ្ទុកឡើងវីដេអូមួយ និងឯកសារ .srt មួយ។",
      [num("size", "Text size (% of video height)", 5.0, 2, 15), sel("color", "Text colour", "white", [("white", "White"), ("yellow", "Yellow")]), sel("position", "Position", "bottom", [("bottom", "Bottom"), ("middle", "Middle"), ("top", "Top")]), boolean("box", "Dark box behind the text", True), sel("quality", "Quality", "medium", Q_OPTS)],
      xkit.files_spec("One video and one .srt subtitle file", VIDEO_EXTS + [".srt"], 2, 2, None), "video")
def video_burn_srt_subtitles(p, files_in, limits):
    srt_i = [i for i, f in enumerate(files_in) if f[0].lower().endswith(".srt")]
    if len(srt_i) != 1:
        raise err("INVALID_FILE_SET", "Upload exactly one video and one .srt subtitle file.")
    vi = 1 - srt_i[0]
    if xkit.sniff(files_in[vi][1]) not in VID_KINDS:
        raise err("INVALID_FILE", "The video does not look like a supported video file. A renamed file is refused.")
    srt = _srt_clean(files_in[srt_i[0]][1])
    cont = same_container(files_in[vi][0], files_in[vi][1])
    with av.workdir() as tmp:
        av.need()
        (src,) = av.stage(tmp, [files_in[vi]])
        info = av.check_video(av.probe(tmp, src))
        H = int(info["video"]["height"])
        with open(f"{tmp}/subs.srt", "wb") as fh:
            fh.write(srt)
        fs = max(8, round(H * p["size"] / 100))
        colour = "&H0000FFFF" if p["color"] == "yellow" else "&H00FFFFFF"
        align = {"bottom": 2, "middle": 5, "top": 8}[p["position"]]
        style = f"FontSize={fs},PrimaryColour={colour},Alignment={align},Outline=2,Shadow=0,MarginV={max(10, H // 20)}" + (",BorderStyle=3,BackColour=&H80000000,Outline=4" if p["box"] else "")
        out = f"out{CONT[cont][0]}"
        vrun(["-i", src, "-map", "0:v:0", "-map", "0:a:0?", "-vf", f"subtitles=subs.srt:force_style='{style}'", *venc(cont, QUALITY[p["quality"]]), "-c:a", "copy" if cont != "webm" else "libopus", *tail(cont), out], tmp)
        return out_video(p, tmp, [files_in[vi]], out, cont, "subtitled", limits, {"subtitleLines": len(re.findall(r"-->", srt.decode("utf-8"))), "fontSizePx": fs})


@tool(CAT, "video-split-into-equal-segments", "edit", "Video Splitter into Equal Segments", "ឧបករណ៍បំបែកវីដេអូជាផ្នែកស្មើគ្នា",
      "Cut a video into equal parts, by number of parts or by length of each part, and download them as a ZIP. Each part is re-encoded so the cuts are exact.",
      "កាត់វីដេអូជាផ្នែកស្មើគ្នា តាមចំនួនផ្នែក ឬប្រវែងនីមួយៗ ហើយទាញយកជា ZIP។ ផ្នែកនីមួយៗត្រូវបានអ៊ិនកូដឡើងវិញដើម្បីកាត់ឱ្យត្រឹមត្រូវ។",
      [sel("mode", "Split by", "parts", [("parts", "Number of parts"), ("seconds", "Length of each part (seconds)")]), num("value", "Number of parts, or seconds per part", 3.0, 1.0, 3600), sel("quality", "Quality", "medium", Q_OPTS)], VFILE, "zip")
def video_split_equal_segments(p, files_in, limits):
    cont = same_container(files_in[0][0], files_in[0][1])
    with av.workdir() as tmp:
        src, info = open_video(tmp, files_in)
        dur = info["duration"]
        if p["mode"] == "parts" and p["value"] != int(p["value"]):
            raise err("INVALID_NUMBER", "The number of parts must be a whole number.")
        seg = dur / p["value"] if p["mode"] == "parts" else float(p["value"])
        n = math.ceil(dur / seg - 1e-6)
        if n < 2:
            raise err("NOTHING_TO_SPLIT", f"The video is {dur:.1f} s long, so it makes only one part. Use a shorter part length.")
        if n > 30:
            raise err("TOO_MANY_PARTS", f"This would make {n} files. The limit is 30.")
        ext = CONT[cont][0]
        vrun(["-i", src, "-map", "0:v:0", "-map", "0:a:0?", *venc(cont, QUALITY[p["quality"]]), *aenc(cont), "-force_key_frames", f"expr:gte(t,n_forced*{seg:.4f})", "-f", "segment", "-segment_time", f"{seg:.4f}", "-reset_timestamps", "1", *(["-segment_format_options", "movflags=+faststart"] if cont in ("mp4", "mov") else []), f"seg%03d{ext}"], tmp)
        import os
        names = sorted(f for f in os.listdir(tmp) if f.startswith("seg") and f.endswith(ext))
        if len(names) < 2:
            raise err("MEDIA_ERROR", "The video could not be split. Try another part length.")
        members = [(f"{stem_of(files_in)}-part{i + 1:02d}{ext}", av.read(tmp, nm)) for i, nm in enumerate(names)]
        data = zip_bytes(members)
        return binary(p, data, f"{stem_of(files_in)}-segments.zip", "application/zip", limits, {"parts": len(members), "partSeconds": round(seg, 2), "bytes": len(data)})


_IMG_EXTS = [".jpg", ".jpeg", ".png", ".webp", ".bmp"]
_SIZES = {"1280x720": (1280, 720), "1920x1080": (1920, 1080), "1080x1920": (1080, 1920), "1080x1080": (1080, 1080), "854x480": (854, 480)}


@tool(CAT, "video-image-slideshow-maker", "edit", "Photo Slideshow Video Maker", "ឧបករណ៍ធ្វើវីដេអូស្លាយពីរូបថត",
      "Turn 2 to 30 pictures into a slideshow MP4 with an optional crossfade and an optional music track. Upload the pictures in order, with one audio file if you want music.",
      "បង្កើតវីដេអូស្លាយ MP4 ពីរូបភាព 2 ដល់ 30 ជាមួយ crossfade ជាជម្រើស និងតន្ត្រីជាជម្រើស។ ផ្ទុកឡើងរូបភាពតាមលំដាប់ និងឯកសារសំឡេងមួយបើចង់បានតន្ត្រី។",
      [num("seconds", "Seconds per picture", 3.0, 1.0, 15), sel("size", "Video size", "1280x720", [("1280x720", "1280 x 720 (HD)"), ("1920x1080", "1920 x 1080 (Full HD)"), ("854x480", "854 x 480"), ("1080x1920", "1080 x 1920 (vertical)"), ("1080x1080", "1080 x 1080 (square)")]),
       sel("fit", "Picture fit", "contain", [("contain", "Show the whole picture (black bars)"), ("cover", "Fill the screen (crop edges)")]), sel("transition", "Between pictures", "fade", [("none", "Straight cut"), ("fade", "Crossfade (0.5 s)")]), sel("quality", "Quality", "medium", Q_OPTS)],
      xkit.files_spec("Pictures (2 to 30) and optional one audio file", _IMG_EXTS + AUD_EXTS, 2, 31, ("png", "jpg", "webp", "bmp") + AUD_KINDS + ("mp4",)), "video")
def video_image_slideshow_maker(p, files_in, limits):
    from PIL import Image, ImageOps
    av.need()
    imgs = [f for f in files_in if xkit.sniff(f[1]) in ("png", "jpg", "webp", "bmp")]
    auds = [f for f in files_in if f not in imgs]
    if len(auds) > 1:
        raise err("TOO_MANY_AUDIO", "Add at most one audio file.")
    if not 2 <= len(imgs) <= 30:
        raise err("WRONG_PICTURE_COUNT", f"Add between 2 and 30 pictures (you added {len(imgs)}).")
    W, H = _SIZES[p["size"]]
    frames = max(1, math.floor(float(p["seconds"]) * 25 + 0.5))  # every picture becomes exactly this many 25 fps frames
    d = frames / 25
    cf = 0.5 if p["transition"] == "fade" else 0.0
    if cf and d < 1.0:
        raise err("INVALID_RANGE", "Crossfade needs at least 1 second per picture.")
    n = len(imgs)
    total = n * d - (n - 1) * cf
    if total > 900:
        raise err("SLIDESHOW_TOO_LONG", f"The slideshow would be {total / 60:.0f} minutes. The limit is 15 minutes.")
    with av.workdir() as tmp:
        av.need()
        for i, (nm, data) in enumerate(imgs):
            im = xkit.open_img(data)
            im = ImageOps.exif_transpose(im).convert("RGB")
            im = ImageOps.fit(im, (W, H), Image.LANCZOS) if p["fit"] == "cover" else ImageOps.pad(im, (W, H), Image.LANCZOS, color=(0, 0, 0))
            im.save(f"{tmp}/img{i:02d}.png")
        # Each picture is read once (one frame) and repeated by the loop filter into a clip of exactly `frames`
        # frames with clean timestamps, instead of an endless "-loop 1" input cut by -t: that form can end with no
        # packets at all under the ffmpeg 7 scheduler ("Nothing was written into output file").
        ins = [x for i in range(n) for x in ("-framerate", "25", "-i", f"img{i:02d}.png")]
        parts = [f"[{i}:v]loop=loop={frames - 1}:size=1:start=0,setpts=N/25/TB,setsar=1,format=yuv420p,fps=25[v{i}]" for i in range(n)]
        if cf:
            chain, prev = [], "v0"
            for i in range(1, n):
                nxt = f"x{i}" if i < n - 1 else "vout"
                chain.append(f"[{prev}][v{i}]xfade=transition=fade:duration={cf}:offset={i * (d - cf):.3f}[{nxt}]")
                prev = nxt
            fc = ";".join(parts + chain)
        else:
            fc = ";".join(parts + ["".join(f"[v{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=0[vout]"])
        amap, ain = [], []
        if auds:
            (aname,) = av.stage(tmp, auds, "aud")
            av.check_audio(av.probe(tmp, aname))
            ain = ["-i", aname]
            fc += f";[{n}:a]apad,atrim=0:{total:.3f},afade=t=out:st={max(0.0, total - 1.5):.3f}:d=1.5[aout]"
            amap = ["-map", "[aout]", *aenc("mp4")]
        vrun([*ins, *ain, "-filter_complex", fc, "-map", "[vout]", *amap, *venc("mp4", QUALITY[p["quality"]]), "-t", f"{total:.3f}", "-movflags", "+faststart", "out.mp4"], tmp)
        return _slide_result(p, tmp, limits, n, d, total, W, H, bool(auds))


def _slide_result(p, tmp, limits, n, d, total, W, H, music):
    data = av.read(tmp, "out.mp4", limits)
    return binary(p, data, "slideshow.mp4", "video/mp4", limits, {"pictures": n, "secondsPerPicture": d, "expectedSeconds": round(total, 2), "width": W, "height": H, "hasMusic": music, "format": "mp4", "bytes": len(data)})
