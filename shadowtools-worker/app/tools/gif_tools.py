"""Category 15: GIF & Animation Tools (cat_gif). 16 tools on Pillow + numpy; no ffmpeg, no network, no AI."""
from __future__ import annotations

import io
import json
import math

from PIL import Image, ImageDraw, ImageSequence

from . import file_common as fc
from . import xkit
from .gif_common import (IMG_KINDS, MAX_FRAMES, MIN_MS, Anim, check_size, encode_png, font, gif_bytes, has_alpha, hex_rgba, load_anim, load_stills, palette_size,
                         parse_frame_list, quantize, text_size, webp_bytes, zip_bytes)
from .xkit import area, binary, boolean, err, num, rep, sel, text, tool

CAT = "gif"
xkit.group_limits(CAT, {
    "create": "Pictures must be PNG, JPG, WebP or GIF (checked by content, not only by name). At most 60 pictures, 300 frames, 2048 px per side and 4 million pixels per frame.",
    "edit": "One animated GIF or WebP at a time. At most 300 frames, 2048 px per side and 4 million pixels per frame. Frame timing is kept unless you change it. GIF uses at most 256 colours per frame.",
    "extract": "One animation or sprite sheet at a time. At most 300 frames, 2048 px per side and 4 million pixels per frame. Nothing is uploaded anywhere else.",
})
STILLS = xkit.files_spec("Pictures", [".png", ".jpg", ".jpeg", ".webp", ".gif"], 2, 60, IMG_KINDS)
ANIM = xkit.files_spec("Animated GIF or WebP", [".gif", ".webp"], 1, 1, ("gif", "webp"))
SHEET = xkit.files_spec("Sprite sheet", [".png", ".webp", ".jpg", ".jpeg", ".gif"], 1, 1, IMG_KINDS)
POSITIONS = [("bottom-right", "Bottom right"), ("bottom-center", "Bottom centre"), ("bottom-left", "Bottom left"), ("center", "Centre"), ("top-right", "Top right"), ("top-center", "Top centre"), ("top-left", "Top left")]
LOOPNOTE = "The animation keeps its loop setting unless you change it."


def _out(p, files_in, suffix: str, ext: str = "gif"):
    return f"{xkit.stem_of(files_in, 'animation')}-{suffix}.{ext}"


def _gif_result(p, files_in, a: Anim, suffix: str, limits, loop="keep", colors=256, dither=True, meta=None):
    lp = a.loop if loop == "keep" else loop
    data = gif_bytes(a.frames, a.durs, lp, colors, dither)
    m = {"frames": len(a.frames), "width": a.size[0], "height": a.size[1], "totalMs": sum(a.durs)}
    m.update(meta or {})
    return binary(p, data, _out(p, files_in, suffix), "image/gif", limits, m)


def _crossfade(frames, durs, n):
    if n <= 0 or len(frames) < 2:
        return frames, durs
    of, od = [], []
    for i, f in enumerate(frames):
        of.append(f)
        od.append(durs[i])
        nxt = frames[(i + 1) % len(frames)]
        if i == len(frames) - 1:
            break
        for k in range(1, n + 1):
            of.append(Image.blend(f, nxt, k / (n + 1)))
            od.append(max(MIN_MS, durs[i] // (n + 1)))
    if len(of) > MAX_FRAMES:
        raise err("TOO_MANY_FRAMES", f"With crossfade the animation would have {len(of)} frames. The limit is {MAX_FRAMES}.")
    return of, od


# ------------------------------------------------------------------ 1
@tool(CAT, "gif-maker-from-images", "create", "GIF Maker from Images", "ឧបករណ៍បង្កើត GIF ពីរូបភាព",
      "Turn 2 to 60 pictures into an animated GIF with your own speed, loop count, size and optional crossfade.",
      "បំលែងរូបភាព ២ ដល់ ៦០ ទៅជា GIF មានចលនា ជាមួយល្បឿន ចំនួនរង្វិល ទំហំ និងការលាយរូបតាមជម្រើស។",
      [num("fps", "Frames per second", 10, 1, 50), num("loop", "Loop count (0 = forever)", 0, 0, 100), num("max_side", "Longest side (px)", 480, 32, 2048),
       sel("fit", "Fit pictures", "contain", [("contain", "Fit inside (no cropping)"), ("cover", "Fill and crop"), ("stretch", "Stretch")]),
       num("crossfade", "Crossfade frames between pictures", 0, 0, 10), text("background", "Background (empty = transparent)", "", "#FFFFFF", "#FFFFFF")], STILLS, "gif")
def gif_maker_from_images(p, files_in, limits):
    bg = hex_rgba(p["background"], (255, 255, 255, 0)) if p["background"] else (255, 255, 255, 0)
    frames = load_stills(files_in, p["max_side"], p["fit"], bg)
    durs = [max(MIN_MS, round(1000 / p["fps"]))] * len(frames)
    frames, durs = _crossfade(frames, durs, p["crossfade"])
    return _gif_result(p, files_in, Anim(frames, durs, p["loop"]), "animation", limits, loop=p["loop"], meta={"fps": p["fps"]})


# ------------------------------------------------------------------ 2
@tool(CAT, "animated-webp-maker", "create", "Animated WebP Maker", "ឧបករណ៍បង្កើត WebP មានចលនា",
      "Turn 2 to 60 pictures into an animated WebP, lossy or lossless, usually much smaller than a GIF.",
      "បំលែងរូបភាព ២ ដល់ ៦០ ទៅជា WebP មានចលនា បែប lossy ឬ lossless ដែលជាទូទៅតូចជាង GIF ច្រើន។",
      [num("fps", "Frames per second", 10, 1, 50), num("loop", "Loop count (0 = forever)", 0, 0, 100), num("max_side", "Longest side (px)", 480, 32, 2048),
       sel("fit", "Fit pictures", "contain", [("contain", "Fit inside (no cropping)"), ("cover", "Fill and crop"), ("stretch", "Stretch")]),
       num("quality", "Quality (lossy)", 80, 1, 100), boolean("lossless", "Lossless", False)], STILLS, "webp")
def animated_webp_maker(p, files_in, limits):
    frames = load_stills(files_in, p["max_side"], p["fit"])
    d = max(MIN_MS, round(1000 / p["fps"]))
    data = webp_bytes(frames, [d] * len(frames), p["loop"], p["quality"], p["lossless"])
    return binary(p, data, "animation.webp", "image/webp", limits, {"frames": len(frames), "width": frames[0].width, "height": frames[0].height, "bytes": len(data)})


# ------------------------------------------------------------------ 3
@tool(CAT, "gif-optimizer-compressor", "edit", "GIF Optimizer & Compressor", "ឧបករណ៍បង្រួម និងបង្កើនប្រសិទ្ធភាព GIF",
      "Make a GIF smaller by reducing colours, dropping repeated frames and scaling, and see the size before and after.",
      "ធ្វើឱ្យ GIF តូចជាងមុនដោយកាត់បន្ថយពណ៌ លុបស៊ុមដដែលៗ និងបង្រួមទំហំ ហើយមើលទំហំមុន និងក្រោយ។",
      [num("colors", "Colours (16-256)", 128, 16, 256), boolean("dedupe", "Merge identical neighbouring frames", True), num("scale", "Scale (%)", 100, 10, 100), boolean("dither", "Dither (smoother gradients)", True)], ANIM, "gif")
def gif_optimizer_compressor(p, files_in, limits):
    a = load_anim(files_in[0][1])
    frames, durs = list(a.frames), list(a.durs)
    if p["dedupe"]:
        nf, nd = [frames[0]], [durs[0]]
        for f, d in zip(frames[1:], durs[1:]):
            if f.tobytes() == nf[-1].tobytes():
                nd[-1] += d
            else:
                nf.append(f)
                nd.append(d)
        frames, durs = nf, nd
    if p["scale"] < 100:
        w, h = max(1, round(a.size[0] * p["scale"] / 100)), max(1, round(a.size[1] * p["scale"] / 100))
        frames = [f.resize((w, h), Image.LANCZOS) for f in frames]
    before = len(files_in[0][1])
    data = gif_bytes(frames, durs, a.loop, p["colors"], p["dither"])
    return binary(p, data, _out(p, files_in, "optimized"), "image/gif", limits, {"originalBytes": before, "newBytes": len(data), "savedPercent": round((1 - len(data) / before) * 100, 1),
                                                                                  "framesBefore": len(a.frames), "framesAfter": len(frames)})


# ------------------------------------------------------------------ 4
@tool(CAT, "gif-resizer-cropper", "edit", "GIF Resizer & Cropper", "ឧបករណ៍កែទំហំ និងកាត់ GIF",
      "Resize or crop every frame of an animated GIF while keeping the frame timing and loop.",
      "កែទំហំ ឬកាត់គ្រប់ស៊ុមនៃ GIF មានចលនា ដោយរក្សាពេលវេលាស៊ុម និងការរង្វិល។",
      [sel("mode", "Action", "resize", [("resize", "Resize"), ("crop", "Crop")]), num("width", "New width (px, 0 = automatic)", 320, 0, 2048), num("height", "New height (px, 0 = automatic)", 0, 0, 2048),
       num("crop_x", "Crop: left (px)", 0, 0, 4096), num("crop_y", "Crop: top (px)", 0, 0, 4096), num("crop_w", "Crop: width (px)", 100, 1, 4096), num("crop_h", "Crop: height (px)", 100, 1, 4096)], ANIM, "gif")
def gif_resizer_cropper(p, files_in, limits):
    a = load_anim(files_in[0][1])
    w0, h0 = a.size
    if p["mode"] == "crop":
        x, y, w, h = p["crop_x"], p["crop_y"], p["crop_w"], p["crop_h"]
        if x + w > w0 or y + h > h0:
            raise err("INVALID_RANGE", f"The crop box ({x},{y} + {w}x{h}) is outside the {w0}x{h0} animation.")
        frames = [f.crop((x, y, x + w, y + h)) for f in a.frames]
    else:
        w, h = p["width"], p["height"]
        if not w and not h:
            raise err("INVALID_RANGE", "Enter a width, a height, or both.")
        w = w or max(1, round(w0 * h / h0))
        h = h or max(1, round(h0 * w / w0))
        check_size(w, h)
        frames = [f.resize((w, h), Image.LANCZOS) for f in a.frames]
    return _gif_result(p, files_in, Anim(frames, a.durs, a.loop), "resized" if p["mode"] == "resize" else "cropped", limits)


# ------------------------------------------------------------------ 5
@tool(CAT, "gif-frame-extractor", "extract", "GIF Frame Extractor", "ឧបករណ៍ទាញស៊ុមចេញពី GIF",
      "Save all or chosen frames of an animation as PNG pictures in a ZIP, with a list of frame timings.",
      "រក្សាទុកស៊ុមទាំងអស់ ឬស៊ុមដែលបានជ្រើសរើសនៃចលនាជារូប PNG ក្នុង ZIP ជាមួយបញ្ជីពេលវេលាស៊ុម។",
      [text("frames", "Frames (all, or like 1,3,5-8)", "all", "all", "all", "Frame numbers start at 1.")], ANIM, "zip")
def gif_frame_extractor(p, files_in, limits):
    a = load_anim(files_in[0][1])
    idx = parse_frame_list(p["frames"], len(a.frames))
    members, info = [], []
    for i in idx:
        members.append((f"frame_{i + 1:03d}.png", encode_png(a.frames[i])))
        info.append({"frame": i + 1, "durationMs": a.durs[i]})
    members.append(("frames.json", json.dumps({"width": a.size[0], "height": a.size[1], "frames": info}, indent=2).encode()))
    return binary(p, zip_bytes(members), f"{xkit.stem_of(files_in, 'animation')}-frames.zip", "application/zip", limits, {"frames": len(idx), "totalFrames": len(a.frames)})


# ------------------------------------------------------------------ 6
@tool(CAT, "gif-speed-fps-changer", "edit", "GIF Speed & FPS Changer", "ឧបករណ៍ប្តូរល្បឿន និង FPS របស់ GIF",
      "Make a GIF faster or slower (0.25x to 4x), or set a target frames-per-second, without changing the frames.",
      "ធ្វើឱ្យ GIF លឿន ឬយឺតជាងមុន (០.២៥x ដល់ ៤x) ឬកំណត់ FPS គោលដៅ ដោយមិនប្តូរស៊ុម។",
      [sel("mode", "Change by", "speed", [("speed", "Speed multiplier"), ("fps", "Target FPS")]), num("speed", "Speed (0.25 to 4)", 2.0, 0.25, 4.0), num("fps", "Target frames per second", 15, 1, 50)], ANIM, "gif")
def gif_speed_fps_changer(p, files_in, limits):
    a = load_anim(files_in[0][1])
    if p["mode"] == "speed":
        durs = [max(MIN_MS, round(d / p["speed"])) for d in a.durs]
    else:
        durs = [max(MIN_MS, round(1000 / p["fps"]))] * len(a.frames)
    return _gif_result(p, files_in, Anim(a.frames, durs, a.loop), "speed", limits, meta={"fpsAfter": round(len(durs) * 1000 / sum(durs), 2)})


# ------------------------------------------------------------------ 7
@tool(CAT, "gif-reverse-boomerang-maker", "edit", "GIF Reverse & Boomerang Maker", "ឧបករណ៍ត្រឡប់ GIF និងបង្កើតបែប Boomerang",
      "Play a GIF backwards, or make a boomerang that plays forward then back in a smooth loop.",
      "ចាក់ GIF ថយក្រោយ ឬបង្កើត boomerang ដែលលេងទៅមុខ រួចត្រឡប់មកវិញជារង្វិលរលូន។",
      [sel("mode", "Effect", "boomerang", [("boomerang", "Boomerang (forward then back)"), ("reverse", "Reverse only")])], ANIM, "gif")
def gif_reverse_boomerang_maker(p, files_in, limits):
    a = load_anim(files_in[0][1])
    if p["mode"] == "reverse":
        frames, durs = a.frames[::-1], a.durs[::-1]
    else:
        frames = a.frames + a.frames[-2:0:-1]
        durs = a.durs + a.durs[-2:0:-1]
    if len(frames) > MAX_FRAMES:
        raise err("TOO_MANY_FRAMES", f"The boomerang would have {len(frames)} frames. The limit is {MAX_FRAMES}.")
    return _gif_result(p, files_in, Anim(frames, durs, 0 if p["mode"] == "boomerang" else a.loop), p["mode"], limits)


# ------------------------------------------------------------------ 8
@tool(CAT, "gif-rotate-flip-editor", "edit", "GIF Rotate & Flip Editor", "ឧបករណ៍បង្វិល និងត្រឡប់ GIF",
      "Rotate a GIF by 90, 180 or 270 degrees and mirror it horizontally or vertically, on every frame.",
      "បង្វិល GIF ៩០ ១៨០ ឬ ២៧០ ដឺក្រេ និងបញ្ច្រាសផ្ដេក ឬបញ្ឈរ លើគ្រប់ស៊ុម។",
      [sel("rotate", "Rotate (clockwise)", "90", [("0", "None"), ("90", "90 degrees"), ("180", "180 degrees"), ("270", "270 degrees")]),
       sel("flip", "Flip", "none", [("none", "None"), ("horizontal", "Horizontal (mirror)"), ("vertical", "Vertical"), ("both", "Both")])], ANIM, "gif")
def gif_rotate_flip_editor(p, files_in, limits):
    a = load_anim(files_in[0][1])
    out = []
    for f in a.frames:
        if p["flip"] in ("horizontal", "both"):
            f = f.transpose(Image.FLIP_LEFT_RIGHT)
        if p["flip"] in ("vertical", "both"):
            f = f.transpose(Image.FLIP_TOP_BOTTOM)
        r = int(p["rotate"])
        if r:
            f = f.rotate(-r, expand=True)
        out.append(f)
    return _gif_result(p, files_in, Anim(out, a.durs, a.loop), "rotated", limits)


# ------------------------------------------------------------------ 9
@tool(CAT, "gif-loop-delay-editor", "edit", "GIF Loop & Delay Editor", "ឧបករណ៍កែរង្វិល និងពេលយឺតរបស់ GIF",
      "Set how many times a GIF loops and the delay between frames: keep each frame's own timing or use one delay for all.",
      "កំណត់ចំនួនដងដែល GIF រង្វិល និងពេលយឺតរវាងស៊ុម៖ រក្សាពេលវេលាដើមនៃស៊ុម ឬប្រើពេលតែមួយសម្រាប់ទាំងអស់។",
      [num("loop", "Loop count (0 = forever)", 0, 0, 100), sel("delay_mode", "Frame delay", "uniform", [("keep", "Keep each frame's delay"), ("uniform", "Same delay for all frames")]),
       num("delay_ms", "Delay (ms)", 100, 20, 10000), num("last_frame_hold", "Extra hold on the last frame (ms)", 0, 0, 10000)], ANIM, "gif")
def gif_loop_delay_editor(p, files_in, limits):
    a = load_anim(files_in[0][1])
    durs = list(a.durs) if p["delay_mode"] == "keep" else [p["delay_ms"]] * len(a.frames)
    durs[-1] += p["last_frame_hold"]
    return _gif_result(p, files_in, Anim(a.frames, durs, p["loop"]), "timing", limits, loop=p["loop"])


# ------------------------------------------------------------------ 10
@tool(CAT, "gif-to-sprite-sheet", "extract", "GIF to Sprite Sheet", "ឧបករណ៍បំលែង GIF ទៅជាតារាង Sprite",
      "Pack all frames of an animation into one grid PNG sprite sheet, with a JSON map of every frame's position and timing.",
      "ដាក់ស៊ុមទាំងអស់នៃចលនាក្នុងតារាង PNG មួយ ជាមួយផែនទី JSON នៃទីតាំង និងពេលវេលានៃស៊ុមនីមួយៗ។",
      [num("columns", "Columns (0 = automatic)", 0, 0, 30), num("padding", "Padding (px)", 0, 0, 20), sel("background", "Background", "transparent", [("transparent", "Transparent"), ("white", "White"), ("black", "Black")])], ANIM, "zip")
def gif_to_sprite_sheet(p, files_in, limits):
    a = load_anim(files_in[0][1])
    n = len(a.frames)
    cols = p["columns"] or math.ceil(math.sqrt(n))
    cols = min(cols, n)
    rows = math.ceil(n / cols)
    w, h = a.size
    pad = p["padding"]
    sw, sh = cols * w + (cols + 1) * pad, rows * h + (rows + 1) * pad
    check_size(sw, sh)
    bg = {"transparent": (0, 0, 0, 0), "white": (255, 255, 255, 255), "black": (0, 0, 0, 255)}[p["background"]]
    sheet = Image.new("RGBA", (sw, sh), bg)
    fmap = []
    for i, f in enumerate(a.frames):
        x, y = pad + (i % cols) * (w + pad), pad + (i // cols) * (h + pad)
        sheet.alpha_composite(f, (x, y))
        fmap.append({"frame": i + 1, "x": x, "y": y, "w": w, "h": h, "durationMs": a.durs[i]})
    meta = {"image": "spritesheet.png", "frameWidth": w, "frameHeight": h, "columns": cols, "rows": rows, "frames": fmap}
    return binary(p, zip_bytes([("spritesheet.png", encode_png(sheet)), ("spritesheet.json", json.dumps(meta, indent=2).encode())]), f"{xkit.stem_of(files_in, 'animation')}-sprites.zip",
                  "application/zip", limits, {"frames": n, "columns": cols, "rows": rows, "sheetWidth": sw, "sheetHeight": sh})


# ------------------------------------------------------------------ 11
@tool(CAT, "sprite-sheet-to-gif", "create", "Sprite Sheet to GIF", "ឧបករណ៍បំលែងតារាង Sprite ទៅជា GIF",
      "Slice an evenly spaced sprite sheet into frames and play them as an animated GIF.",
      "កាត់តារាង sprite ដែលមានគម្លាតស្មើគ្នាជាស៊ុម ហើយចាក់ជា GIF មានចលនា។",
      [num("columns", "Columns", 4, 1, 30), num("rows", "Rows", 4, 1, 30), num("frame_count", "Frames to use (0 = all cells)", 0, 0, 300), num("fps", "Frames per second", 10, 1, 50), num("loop", "Loop count (0 = forever)", 0, 0, 100)],
      SHEET, "gif")
def sprite_sheet_to_gif(p, files_in, limits):
    im = xkit.open_img(files_in[0][1]).convert("RGBA")
    cols, rows = p["columns"], p["rows"]
    if im.width < cols or im.height < rows:
        raise err("INVALID_RANGE", "There are more columns or rows than pixels.")
    cw, ch = im.width // cols, im.height // rows
    check_size(cw, ch)
    cells = [im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)) for r in range(rows) for c in range(cols)]
    if p["frame_count"]:
        if p["frame_count"] > len(cells):
            raise err("INVALID_RANGE", f"The grid has only {len(cells)} cells.")
        cells = cells[:p["frame_count"]]
    if len(cells) > MAX_FRAMES:
        raise err("TOO_MANY_FRAMES", f"{len(cells)} frames is too many. The limit is {MAX_FRAMES}.")
    d = max(MIN_MS, round(1000 / p["fps"]))
    return _gif_result(p, files_in, Anim(cells, [d] * len(cells), p["loop"]), "animation", limits, loop=p["loop"], meta={"cellWidth": cw, "cellHeight": ch})


# ------------------------------------------------------------------ 12
@tool(CAT, "gif-text-watermark-overlay", "edit", "GIF Text Watermark Overlay", "ឧបករណ៍បន្ថែមអក្សរលើ GIF",
      "Add a caption or watermark text to every frame of a GIF, with position, colour, size and opacity.",
      "បន្ថែមអក្សរពណ៌នា ឬសញ្ញាទឹកលើគ្រប់ស៊ុមនៃ GIF ជាមួយទីតាំង ពណ៌ ទំហំ និងភាពច្បាស់។",
      [text("text", "Text", "ShadowTools", "Your caption", "ShadowTools"), sel("position", "Position", "bottom-right", POSITIONS), num("font_size", "Font size (px)", 24, 8, 200),
       text("color", "Text colour", "#FFFFFF", "#FFFFFF", "#FFFFFF"), num("opacity", "Opacity (%)", 85, 10, 100), boolean("outline", "Dark outline for readability", True), num("margin", "Margin (px)", 10, 0, 200)], ANIM, "gif")
def gif_text_watermark_overlay(p, files_in, limits):
    if not p["text"].strip():
        raise err("EMPTY_INPUT", "Please enter the text to add.")
    a = load_anim(files_in[0][1])
    f = font(p["font_size"])
    col = hex_rgba(p["color"], (255, 255, 255, 255))
    alpha = round(255 * p["opacity"] / 100)
    w, h = a.size
    d0 = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    tw, th = text_size(d0, p["text"], f)
    pos, m = p["position"], p["margin"]
    x = m if pos.endswith("left") else (w - tw - m if pos.endswith("right") else (w - tw) // 2)
    y = m if pos.startswith("top") else (h - th - m if pos.startswith("bottom") else (h - th) // 2)
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.text((x, y), p["text"], font=f, fill=(col[0], col[1], col[2], alpha), stroke_width=max(1, p["font_size"] // 14) if p["outline"] else 0, stroke_fill=(0, 0, 0, alpha))
    out = []
    for fr in a.frames:
        c = fr.copy()
        c.alpha_composite(layer)
        out.append(c)
    return _gif_result(p, files_in, Anim(out, a.durs, a.loop), "text", limits)


# ------------------------------------------------------------------ 13
@tool(CAT, "gif-color-palette-reducer", "edit", "GIF Color Palette Reducer", "ឧបករណ៍កាត់បន្ថយចំនួនពណ៌ GIF",
      "Quantize a GIF to 8, 16, 32, 64, 128 or 256 colours with optional Floyd-Steinberg dithering, and see the size change.",
      "កាត់បន្ថយ GIF ទៅ ៨ ១៦ ៣២ ៦៤ ១២៨ ឬ ២៥៦ ពណ៌ ជាមួយ Floyd-Steinberg dithering តាមជម្រើស ហើយមើលការប្តូរទំហំ។",
      [sel("colors", "Colours", "32", [(str(c), f"{c} colours") for c in (8, 16, 32, 64, 128, 256)]), boolean("dither", "Floyd-Steinberg dithering", True)], ANIM, "gif")
def gif_color_palette_reducer(p, files_in, limits):
    a = load_anim(files_in[0][1])
    n = int(p["colors"])
    data = gif_bytes(a.frames, a.durs, a.loop, n, p["dither"])
    after = Image.open(io.BytesIO(data))
    pal = max((palette_size(q.convert("RGBA")) for q in ImageSequence.Iterator(after)), default=0)
    return binary(p, data, _out(p, files_in, f"{n}colors"), "image/gif", limits, {"originalBytes": len(files_in[0][1]), "newBytes": len(data), "colorsRequested": n, "maxColorsInAFrame": pal})


# ------------------------------------------------------------------ 14
def _spinner_frames(style, size, n, fg, bg):
    S = size * 2
    frames = []
    for k in range(n):
        im = Image.new("RGBA", (S, S), bg)
        d = ImageDraw.Draw(im)
        c = S / 2
        t = k / n
        if style == "spinner":
            d.ellipse((S * .1, S * .1, S * .9, S * .9), outline=(fg[0], fg[1], fg[2], 50), width=max(2, S // 12))
            d.arc((S * .1, S * .1, S * .9, S * .9), start=t * 360, end=t * 360 + 100, fill=fg, width=max(2, S // 12))
        elif style == "dots":
            cnt = 8
            for i in range(cnt):
                ang = 2 * math.pi * i / cnt
                a = ((i / cnt - t) % 1.0)
                r = S * (0.045 + 0.05 * (1 - a))
                x, y = c + math.cos(ang) * S * .34, c + math.sin(ang) * S * .34
                d.ellipse((x - r, y - r, x + r, y + r), fill=(fg[0], fg[1], fg[2], int(60 + 195 * (1 - a))))
        elif style == "pulse":
            r = S * (0.15 + 0.3 * t)
            d.ellipse((c - r, c - r, c + r, c + r), fill=(fg[0], fg[1], fg[2], int(255 * (1 - t))))
        elif style == "ring":
            for i in range(12):
                ang = 2 * math.pi * i / 12
                a = ((i / 12 - t) % 1.0)
                x1, y1, x2, y2 = c + math.cos(ang) * S * .25, c + math.sin(ang) * S * .25, c + math.cos(ang) * S * .42, c + math.sin(ang) * S * .42
                d.line((x1, y1, x2, y2), fill=(fg[0], fg[1], fg[2], int(40 + 215 * (1 - a))), width=max(2, S // 24))
        else:  # bars
            for i in range(5):
                hh = S * (0.2 + 0.45 * abs(math.sin(math.pi * (t + i * 0.12))))
                x = S * (0.18 + i * 0.16)
                d.rounded_rectangle((x, c - hh / 2, x + S * .09, c + hh / 2), radius=S // 40, fill=fg)
        frames.append(im.resize((size, size), Image.LANCZOS))
    return frames


_CSS = {
    "spinner": ".spinner{width:{s}px;height:{s}px;border:{b}px solid {c}33;border-top-color:{c};border-radius:50%;animation:spin 1s linear infinite}\n@keyframes spin{to{transform:rotate(360deg)}}",
    "dots": ".dots{display:inline-flex;gap:{g}px}.dots i{width:{d}px;height:{d}px;border-radius:50%;background:{c};animation:blink 1s infinite}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}\n@keyframes blink{0%,80%,100%{opacity:.2}40%{opacity:1}}",
    "pulse": ".pulse{width:{s}px;height:{s}px;border-radius:50%;background:{c};animation:pulse 1s ease-out infinite}\n@keyframes pulse{0%{transform:scale(.3);opacity:1}100%{transform:scale(1);opacity:0}}",
    "ring": ".ring{width:{s}px;height:{s}px;border-radius:50%;border:{b}px dashed {c};animation:spin 1.6s linear infinite}\n@keyframes spin{to{transform:rotate(360deg)}}",
    "bars": ".bars{display:inline-flex;align-items:center;gap:{g}px;height:{s}px}.bars i{width:{d}px;height:40%;background:{c};animation:bar 1s ease-in-out infinite}.bars i:nth-child(2){animation-delay:.12s}.bars i:nth-child(3){animation-delay:.24s}.bars i:nth-child(4){animation-delay:.36s}.bars i:nth-child(5){animation-delay:.48s}\n@keyframes bar{50%{height:100%}}",
}


@tool(CAT, "animated-loading-spinner-generator", "create", "Animated Loading Spinner Generator", "ឧបករណ៍បង្កើតរូប Loading មានចលនា",
      "Design a spinner, dots, pulse, ring or bars loader and download it as a GIF, or copy the matching CSS animation.",
      "រចនា loader បែប spinner dots pulse ring ឬ bars ហើយទាញយកជា GIF ឬចម្លង CSS animation ដែលត្រូវគ្នា។",
      [sel("style", "Style", "spinner", [("spinner", "Spinner arc"), ("dots", "Dots"), ("pulse", "Pulse"), ("ring", "Ring"), ("bars", "Bars")]), num("size", "Size (px)", 96, 32, 256),
       text("color", "Colour", "#2563EB", "#2563EB", "#2563EB"), text("background", "Background (empty = transparent)", "", "#FFFFFF", ""), num("frames", "Frames", 24, 8, 36), num("fps", "Frames per second", 20, 5, 30),
       sel("format", "Result", "gif", [("gif", "GIF picture"), ("css", "CSS code")])], None, "json|gif")
def animated_loading_spinner_generator(p, files_in, limits):
    fg = hex_rgba(p["color"], (37, 99, 235, 255))
    s = p["size"]
    if p["format"] == "css":
        css = _CSS[p["style"]].replace("{s}", str(s)).replace("{b}", str(max(2, s // 12))).replace("{c}", p["color"]).replace("{g}", str(max(2, s // 12))).replace("{d}", str(max(4, s // 6)))
        html = {"dots": '<div class="dots"><i></i><i></i><i></i></div>', "bars": '<div class="bars"><i></i><i></i><i></i><i></i><i></i></div>'}.get(p["style"], f'<div class="{p["style"]}"></div>')
        return rep(p, {"answer": f"CSS for a {p['style']} loader, {s}px, {p['color']}", "style": p["style"], "size": f"{s}px", "css": css, "html": html}, limits)
    bg = hex_rgba(p["background"], (255, 255, 255, 0)) if p["background"] else (255, 255, 255, 0)
    frames = _spinner_frames(p["style"], s, p["frames"], fg, bg)
    d = max(MIN_MS, round(1000 / p["fps"]))
    return binary(p, gif_bytes(frames, [d] * len(frames), 0), f"{p['style']}-loader.gif", "image/gif", limits, {"frames": len(frames), "width": s, "height": s})


# ------------------------------------------------------------------ 15
@tool(CAT, "animated-text-banner-gif-maker", "create", "Animated Text Banner GIF Maker", "ឧបករណ៍បង្កើតបដាអក្សរ GIF មានចលនា",
      "Create a scrolling, typing or fading text banner GIF with your own size, font size and colours.",
      "បង្កើតបដាអក្សរ GIF បែនរំកិល វាយអក្សរ ឬរសាត់ ជាមួយទំហំ ទំហំអក្សរ និងពណ៌ផ្ទាល់ខ្លួន។",
      [text("text", "Banner text", "Welcome to ShadowTools", "Your message", "Welcome to ShadowTools"), sel("effect", "Effect", "scroll", [("scroll", "Scrolling"), ("typing", "Typing"), ("fade", "Fade in and out")]),
       num("width", "Width (px)", 480, 100, 1200), num("height", "Height (px)", 120, 30, 400), num("font_size", "Font size (px)", 40, 8, 120), text("text_color", "Text colour", "#FFFFFF", "#FFFFFF", "#FFFFFF"),
       text("bg_color", "Background colour", "#1E3A8A", "#1E3A8A", "#1E3A8A"), num("frames", "Frames", 40, 8, 120), num("fps", "Frames per second", 15, 2, 30)], None, "gif")
def animated_text_banner_gif_maker(p, files_in, limits):
    msg = p["text"].strip()
    if not msg:
        raise err("EMPTY_INPUT", "Please enter the banner text.")
    if len(msg) > 120:
        raise err("TEXT_TOO_LONG", "The banner text is limited to 120 characters.")
    w, h, n = p["width"], p["height"], p["frames"]
    check_size(w, h)
    f = font(p["font_size"])
    fg, bg = hex_rgba(p["text_color"], (255, 255, 255, 255)), hex_rgba(p["bg_color"], (30, 58, 138, 255))
    d0 = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    tw, th = text_size(d0, msg, f)
    frames = []
    for k in range(n):
        im = Image.new("RGBA", (w, h), bg)
        d = ImageDraw.Draw(im)
        t = k / max(1, n - 1)
        y = (h - th) // 2 - d.textbbox((0, 0), msg, font=f)[1]
        if p["effect"] == "scroll":
            x = w - (w + tw) * k / n
            d.text((x, y), msg, font=f, fill=fg)
        elif p["effect"] == "typing":
            shown = msg[: max(1, round(len(msg) * min(1, t * 1.25)))]
            cursor = "|" if k % 4 < 2 else ""
            d.text((max(8, (w - tw) // 2), y), shown + cursor, font=f, fill=fg)
        else:
            a = math.sin(math.pi * k / n)
            d.text(((w - tw) // 2, y), msg, font=f, fill=(fg[0], fg[1], fg[2], int(255 * a)))
        frames.append(im)
    dms = max(MIN_MS, round(1000 / p["fps"]))
    return binary(p, gif_bytes(frames, [dms] * n, 0), "text-banner.gif", "image/gif", limits, {"frames": n, "width": w, "height": h})


# ------------------------------------------------------------------ 16
@tool(CAT, "gif-metadata-frame-inspector", "extract", "GIF Metadata & Frame Inspector", "ឧបករណ៍ពិនិត្យទិន្នន័យ និងស៊ុមរបស់ GIF",
      "Read an animation's size, frame count, total duration, average FPS, loop setting, transparency and per-frame palette sizes.",
      "អានទំហំ ចំនួនស៊ុម រយៈពេលសរុប FPS ជាមធ្យម ការរង្វិល ភាពថ្លា និងទំហំ palette នៃស៊ុមនីមួយៗរបស់ចលនា។",
      [num("max_rows", "Frames to list", 60, 1, 300)], ANIM, "json")
def gif_metadata_frame_inspector(p, files_in, limits):
    name, data = files_in[0]
    try:
        im = Image.open(io.BytesIO(data))
    except Exception:
        raise err("INVALID_IMAGE", "The animation could not be read.") from None
    check_size(*im.size)
    n = getattr(im, "n_frames", 1)
    if n > MAX_FRAMES:
        raise err("TOO_MANY_FRAMES", f"This animation has {n} frames. The limit is {MAX_FRAMES}.")
    rows, durs, alpha = [], [], False
    for i, fr in enumerate(ImageSequence.Iterator(im)):
        d = int(fr.info.get("duration", 0) or 0)
        durs.append(d)
        pal = len((fr.getpalette() or [])) // 3 if fr.mode == "P" else 0
        tr = "transparency" in fr.info
        alpha = alpha or tr or fr.mode == "RGBA"
        if i < p["max_rows"]:
            rows.append({"frame": i + 1, "durationMs": d, "mode": fr.mode, "paletteColors": pal, "transparent": "yes" if tr else "no", "size": f"{fr.width}x{fr.height}"})
    total = sum(durs)
    loop = im.info.get("loop")
    return rep(p, {"answer": f"{im.size[0]}x{im.size[1]}, {n} frames, {total / 1000:.2f} s", "file": fc.ascii_name(name), "format": im.format or "?", "width": im.size[0], "height": im.size[1], "frames": n,
                   "totalDurationMs": total, "averageFps": round(n * 1000 / total, 2) if total else 0, "loop": "not set (plays once)" if loop is None else ("forever" if loop == 0 else f"{loop} times"),
                   "hasTransparency": "yes" if alpha else "no", "fileBytes": len(data), "frameList": rows,
                   "note": "GIF delays are stored in hundredths of a second, so durations are rounded to 10 ms."}, limits)


# ================================================================== top-up: tools 17-20
def _mask_aa(size, draw_fn, ss=4):
    """Anti-aliased L mask: draw at ss x size, then shrink."""
    w, h = size
    big = Image.new("L", (w * ss, h * ss), 0)
    draw_fn(ImageDraw.Draw(big), w * ss, h * ss, ss)
    return big.resize((w, h), Image.LANCZOS)


# ------------------------------------------------------------------ 17
@tool(CAT, "gif-background-remover", "edit", "GIF Background Remover", "ឧបករណ៍លុបផ្ទៃខាងក្រោយ GIF",
      "Turn a solid or chroma-key background colour in an animated GIF into transparency, with a tolerance for soft edges and compression noise.",
      "ប្តូរពណ៌ផ្ទៃខាងក្រោយរឹង ឬ chroma-key ក្នុង GIF មានចលនាទៅជាភាពថ្លា ជាមួយកម្រិតអត់ធ្មត់សម្រាប់គែមទន់ និងរំខានសម្ពាធ។",
      [sel("source", "Background colour", "color", [("color", "The colour typed below"), ("corner", "Detect from the top-left pixel")]), text("color", "Colour to remove", "#FFFFFF", "#00FF00", "#FFFFFF"),
       num("tolerance", "Tolerance (0 = exact, 255 = everything)", 40, 0, 255), boolean("contiguous", "Only remove areas connected to the edges", False)], ANIM, "gif")
def gif_background_remover(p, files_in, limits):
    a = load_anim(files_in[0][1])
    if p["source"] == "corner":
        key = a.frames[0].getpixel((0, 0))[:3]
    else:
        key = hex_rgba(p["color"], (255, 255, 255, 255))[:3]
    tol = p["tolerance"]
    import numpy as np
    out, cleared = [], 0
    for fr in a.frames:
        arr = np.asarray(fr).astype(np.int32)  # int32: 255**2 * 3 would overflow int16 into negatives / NaN
        dist = np.sqrt(((arr[..., :3].astype(np.int32) - np.array(key, dtype=np.int32)) ** 2).sum(axis=2))
        hit = dist <= tol * 1.732 if tol < 255 else np.ones(dist.shape, bool)
        if p["contiguous"]:
            hit = _flood_from_edges(hit)
        res = arr.astype(np.uint8).copy()
        res[..., 3] = np.where(hit, 0, res[..., 3])
        cleared += int(hit.sum())
        out.append(Image.fromarray(res, "RGBA"))
    if cleared == 0:
        raise err("NOTHING_REMOVED", "No pixels matched that colour. Raise the tolerance or pick the exact background colour.")
    total = a.size[0] * a.size[1] * len(out)
    return _gif_result(p, files_in, Anim(out, a.durs, a.loop), "transparent", limits, meta={"removedPercent": round(cleared / total * 100, 1), "keyColor": "#%02X%02X%02X" % key})


def _flood_from_edges(hit):
    """Keep only the True pixels that connect to the picture border (4-connected)."""
    import numpy as np
    h, w = hit.shape
    keep = np.zeros_like(hit)
    stack = [(0, x) for x in range(w)] + [(h - 1, x) for x in range(w)] + [(y, 0) for y in range(h)] + [(y, w - 1) for y in range(h)]
    while stack:
        y, x = stack.pop()
        if 0 <= y < h and 0 <= x < w and hit[y, x] and not keep[y, x]:
            keep[y, x] = True
            stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    return keep


# ------------------------------------------------------------------ 18
@tool(CAT, "gif-crop-circle-rounded", "edit", "GIF Circle & Rounded Corner Cropper", "ឧបករណ៍កាត់ GIF ជារង្វង់ ឬជ្រុងមូល",
      "Crop an animated GIF into a circle or a rounded-corner frame. The area outside the shape becomes transparent.",
      "កាត់ GIF មានចលនាជារង្វង់ ឬស៊ុមជ្រុងមូល។ ផ្នែកក្រៅរូបរាងក្លាយជាថ្លា។",
      [sel("shape", "Shape", "circle", [("circle", "Circle (centre square)"), ("rounded", "Rounded corners")]), num("radius", "Corner roundness (% of the shorter side)", 20, 1, 50)], ANIM, "gif")
def gif_crop_circle_rounded(p, files_in, limits):
    a = load_anim(files_in[0][1])
    w, h = a.size
    if p["shape"] == "circle":
        s = min(w, h)
        box = ((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s)
        size = (s, s)
        mask = _mask_aa(size, lambda d, W, H, ss: d.ellipse((0, 0, W - 1, H - 1), fill=255))
    else:
        box, size = (0, 0, w, h), (w, h)
        r = p["radius"] / 100 * min(w, h)
        mask = _mask_aa(size, lambda d, W, H, ss: d.rounded_rectangle((0, 0, W - 1, H - 1), radius=r * ss, fill=255))
    out = []
    for fr in a.frames:
        c = fr.crop(box)
        al = c.getchannel("A")
        from PIL import ImageChops
        c.putalpha(ImageChops.multiply(al, mask))
        out.append(c)
    return _gif_result(p, files_in, Anim(out, a.durs, a.loop), p["shape"], limits)


# ------------------------------------------------------------------ 19
@tool(CAT, "gif-border-frame-adder", "edit", "GIF Border & Frame Adder", "ឧបករណ៍បន្ថែមស៊ុម និងបន្ទាត់ជុំវិញ GIF",
      "Add a solid border around every frame of an animated GIF, with optional rounded corners. The border can grow the picture or be drawn inside it.",
      "បន្ថែមស៊ុមរឹងជុំវិញគ្រប់ស៊ុមនៃ GIF មានចលនា ជាមួយជ្រុងមូលតាមជម្រើស។ ស៊ុមអាចពង្រីករូប ឬគូរខាងក្នុង។",
      [num("width", "Border width (px)", 12, 1, 200), text("color", "Border colour", "#2563EB", "#2563EB", "#2563EB"), sel("mode", "Placement", "outside", [("outside", "Outside (makes the picture bigger)"), ("inside", "Inside (covers the edge)")]),
       num("radius", "Rounded corners (px, 0 = square)", 0, 0, 200)], ANIM, "gif")
def gif_border_frame_adder(p, files_in, limits):
    a = load_anim(files_in[0][1])
    w, h = a.size
    bw = p["width"]
    col = hex_rgba(p["color"], (37, 99, 235, 255))
    W, H = (w + 2 * bw, h + 2 * bw) if p["mode"] == "outside" else (w, h)
    check_size(W, H)
    if p["mode"] == "inside" and bw * 2 >= min(w, h):
        raise err("INVALID_RANGE", "The border is too wide for this picture.")
    rad = min(p["radius"], min(W, H) // 2)
    out_mask = _mask_aa((W, H), lambda d, X, Y, ss: d.rounded_rectangle((0, 0, X - 1, Y - 1), radius=rad * ss, fill=255)) if rad else None
    out = []
    for fr in a.frames:
        base = Image.new("RGBA", (W, H), col)
        if p["mode"] == "outside":
            base.alpha_composite(fr, (bw, bw))
        else:
            inner = fr.crop((bw, bw, w - bw, h - bw))
            base = fr.copy()
            frame = Image.new("RGBA", (W, H), col)
            frame.alpha_composite(inner, (bw, bw))
            base = frame
        if out_mask is not None:
            from PIL import ImageChops
            base.putalpha(ImageChops.multiply(base.getchannel("A"), out_mask))
        out.append(base)
    return _gif_result(p, files_in, Anim(out, a.durs, a.loop), "framed", limits, meta={"borderPx": bw})


# ------------------------------------------------------------------ 20
@tool(CAT, "apng-to-gif-converter", "edit", "APNG to GIF Converter", "ឧបករណ៍បំលែង APNG ទៅ GIF",
      "Convert an animated PNG (APNG) to an animated GIF, or turn an animated GIF into an animated PNG. The direction is detected from the file.",
      "បំលែង PNG មានចលនា (APNG) ទៅ GIF មានចលនា ឬបំលែង GIF ទៅ PNG មានចលនា។ ទិសដៅត្រូវបានរកឃើញពីឯកសារ។",
      [sel("to", "Convert to", "auto", [("auto", "Automatic (the other format)"), ("gif", "GIF"), ("apng", "Animated PNG")]), num("colors", "Colours (for GIF output)", 256, 2, 256), boolean("dither", "Smooth colours with dithering (GIF)", True)],
      xkit.files_spec("Animated PNG or GIF", [".apng", ".png", ".gif"], 1, 1, ("png", "gif")), "image")
def apng_to_gif_converter(p, files_in, limits):
    data = files_in[0][1]
    is_gif = data[:3] == b"GIF"
    target = p["to"] if p["to"] != "auto" else ("apng" if is_gif else "gif")
    a = load_anim(data)
    if target == "gif":
        if is_gif:
            raise err("SAME_FORMAT", "The file is already a GIF. Choose 'Animated PNG' or 'Automatic'.")
        return _gif_result(p, files_in, a, "converted", limits, colors=p["colors"], dither=p["dither"])
    if not is_gif and getattr(Image.open(io.BytesIO(data)), "n_frames", 1) < 1:
        raise err("INVALID_IMAGE", "The PNG has no frames.")
    buf = io.BytesIO()
    a.frames[0].save(buf, "PNG", save_all=True, append_images=a.frames[1:], duration=list(a.durs), loop=int(a.loop or 0), disposal=1)
    return binary(p, buf.getvalue(), _out(p, files_in, "converted", "png"), "image/png", limits, {"frames": len(a.frames), "width": a.size[0], "height": a.size[1], "totalMs": sum(a.durs)})
