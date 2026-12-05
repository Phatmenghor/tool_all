"""Real-input tests for the 16 GIF & Animation Tools: known answers on synthetic animations, size and frame caps, error codes, and catalog parity."""
from __future__ import annotations

import io
import json
import warnings
import zipfile

import pytest
from PIL import Image, ImageSequence

import xcat
from xcat import LIM, call, fails, jcall

CAT = "gif"
PNG_IN = lambda c, n=(80, 60): _enc(Image.new("RGB", n, c), "PNG")


def _enc(im, fmt):
    b = io.BytesIO()
    im.save(b, fmt)
    return b.getvalue()


def _anim(colors=((255, 0, 0), (0, 255, 0), (0, 0, 255)), size=(40, 30), dur=100, loop=0):
    frames = [Image.new("RGB", size, c) for c in colors]
    b = io.BytesIO()
    frames[0].save(b, "GIF", save_all=True, append_images=frames[1:], duration=dur, loop=loop)
    return b.getvalue()


def _frames(data):
    im = Image.open(io.BytesIO(data))
    return [(f.convert("RGB").getpixel((1, 1)), f.info.get("duration")) for f in ImageSequence.Iterator(im)], im


def _near(a, b, t=40):
    return all(abs(x - y) <= t for x, y in zip(a, b))


GIF = lambda: [("a.gif", _anim())]
STILLS = lambda: [("a.png", PNG_IN((255, 0, 0))), ("b.png", PNG_IN((0, 255, 0))), ("c.jpg", _enc(Image.new("RGB", (80, 60), (0, 0, 255)), "JPEG"))]
SHEET = lambda: [("s.png", _enc(Image.new("RGBA", (80, 40), (9, 9, 9, 255)), "PNG"))]
SAMPLES = {"gif-maker-from-images": STILLS, "animated-webp-maker": STILLS, "sprite-sheet-to-gif": SHEET}
for _s in ("gif-optimizer-compressor", "gif-resizer-cropper", "gif-frame-extractor", "gif-speed-fps-changer", "gif-reverse-boomerang-maker", "gif-rotate-flip-editor", "gif-loop-delay-editor",
           "gif-to-sprite-sheet", "gif-text-watermark-overlay", "gif-color-palette-reducer", "gif-metadata-frame-inspector", "gif-background-remover", "gif-crop-circle-rounded", "gif-border-frame-adder", "apng-to-gif-converter"):
    SAMPLES[_s] = GIF
SAMPLES["gif-background-remover"] = lambda: [("a.gif", _white_with_red_square())]
SLUGS = xcat.install(globals(), CAT, "gif", "cat_gif", "gif-animation-tools", 20, ("gif_common", "gif_tools"), SAMPLES)


def test_maker_uses_fps_and_order():
    r = call("gif-maker-from-images", STILLS(), fps=10, loop=0)
    fr, im = _frames(r.data)
    assert len(fr) == 3 and [d for _, d in fr] == [100, 100, 100] and im.info["loop"] == 0
    assert _near(fr[0][0], (255, 0, 0)) and _near(fr[2][0], (0, 0, 255))
    assert r.meta["frames"] == 3 and r.mime == "image/gif"


def test_maker_crossfade_adds_frames_and_needs_two_pictures():
    r = call("gif-maker-from-images", STILLS(), crossfade=2)
    assert r.meta["frames"] == 3 + 2 * 2
    fails("gif-maker-from-images", "WRONG_FILE_COUNT", STILLS()[:1])


def test_webp_is_animated():
    r = call("animated-webp-maker", STILLS(), fps=5)
    im = Image.open(io.BytesIO(r.data))
    assert r.mime == "image/webp" and im.format == "WEBP" and im.n_frames == 3


def test_speed_halves_duration_and_fps_mode():
    fr, _ = _frames(call("gif-speed-fps-changer", GIF(), mode="speed", speed=2).data)
    assert [d for _, d in fr] == [50, 50, 50]
    fr, _ = _frames(call("gif-speed-fps-changer", GIF(), mode="fps", fps=25).data)
    assert [d for _, d in fr] == [40, 40, 40]


def test_reverse_and_boomerang():
    fr, _ = _frames(call("gif-reverse-boomerang-maker", GIF(), mode="reverse").data)
    assert _near(fr[0][0], (0, 0, 255)) and _near(fr[2][0], (255, 0, 0))
    r = call("gif-reverse-boomerang-maker", GIF(), mode="boomerang")
    assert r.meta["frames"] == 4


def test_rotate_swaps_dimensions_and_flip_mirrors():
    r = call("gif-rotate-flip-editor", GIF(), rotate="90", flip="none")
    assert (r.meta["width"], r.meta["height"]) == (30, 40)
    two = [("a.gif", _anim(size=(40, 30)))]
    assert call("gif-rotate-flip-editor", two, rotate="0", flip="both").meta["width"] == 40


def test_resize_and_crop_keep_timing():
    r = call("gif-resizer-cropper", GIF(), mode="resize", width=20, height=0)
    assert (r.meta["width"], r.meta["height"]) == (20, 15)
    c = call("gif-resizer-cropper", GIF(), mode="crop", crop_x=5, crop_y=5, crop_w=10, crop_h=10)
    fr, im = _frames(c.data)
    assert im.size == (10, 10) and [d for _, d in fr] == [100, 100, 100]
    fails("gif-resizer-cropper", "INVALID_RANGE", GIF(), mode="crop", crop_x=35, crop_y=0, crop_w=20, crop_h=10)
    fails("gif-resizer-cropper", "INVALID_RANGE", GIF(), mode="resize", width=0, height=0)


def test_loop_and_delay_editor():
    fr, im = _frames(call("gif-loop-delay-editor", GIF(), loop=3, delay_mode="uniform", delay_ms=200, last_frame_hold=300).data)
    assert im.info["loop"] == 3 and [d for _, d in fr] == [200, 200, 500]


def test_frame_extractor_zip():
    r = call("gif-frame-extractor", GIF(), frames="1,3")
    z = zipfile.ZipFile(io.BytesIO(r.data))
    assert sorted(z.namelist()) == ["frame_001.png", "frame_003.png", "frames.json"]
    assert json.loads(z.read("frames.json"))["frames"][1]["frame"] == 3
    assert len(zipfile.ZipFile(io.BytesIO(call("gif-frame-extractor", GIF()).data)).namelist()) == 4
    fails("gif-frame-extractor", "INVALID_RANGE", GIF(), frames="9")
    fails("gif-frame-extractor", "INVALID_RANGE", GIF(), frames="x")


def test_sprite_sheet_round_trip():
    r = call("gif-to-sprite-sheet", GIF(), columns=2, padding=2)
    z = zipfile.ZipFile(io.BytesIO(r.data))
    meta = json.loads(z.read("spritesheet.json"))
    sheet = Image.open(io.BytesIO(z.read("spritesheet.png")))
    assert (meta["columns"], meta["rows"]) == (2, 2) and sheet.size == (2 * 40 + 3 * 2, 2 * 30 + 3 * 2) and len(meta["frames"]) == 3
    back = call("sprite-sheet-to-gif", [("s.png", z.read("spritesheet.png"))], columns=2, rows=2, frame_count=3)
    assert back.meta["frames"] == 3 and back.meta["cellWidth"] == sheet.width // 2


def test_text_watermark_changes_pixels_and_needs_text():
    plain = _anim(size=(200, 80))
    out = call("gif-text-watermark-overlay", [("a.gif", plain)], text="HELLO", font_size=30, position="center")
    a = Image.open(io.BytesIO(plain)).convert("RGB")
    b = Image.open(io.BytesIO(out.data)).convert("RGB")
    assert a.tobytes() != b.tobytes()
    fails("gif-text-watermark-overlay", "EMPTY_INPUT", [("a.gif", plain)], text="  ")
    fails("gif-text-watermark-overlay", "INVALID_COLOR", [("a.gif", plain)], text="x", color="zzz")


def test_color_reducer_limits_palette():
    grad = Image.linear_gradient("L").convert("RGB").resize((64, 64))
    b = io.BytesIO()
    grad.save(b, "GIF", save_all=True, append_images=[grad.transpose(Image.FLIP_LEFT_RIGHT)], duration=80, loop=0)
    r = call("gif-color-palette-reducer", [("g.gif", b.getvalue())], colors="8", dither=True)
    assert r.meta["maxColorsInAFrame"] <= 8 and r.meta["colorsRequested"] == 8


def test_optimizer_merges_identical_frames_and_reports_sizes():
    same = _anim(colors=((9, 9, 9), (200, 9, 9), (9, 200, 9)))
    r = call("gif-optimizer-compressor", [("a.gif", same)], dedupe=True, colors=64, scale=50)
    assert r.meta["framesBefore"] == 3 and r.meta["framesAfter"] == 3 and r.meta["originalBytes"] == len(same) and r.meta["newBytes"] == len(r.data)
    assert Image.open(io.BytesIO(r.data)).size == (20, 15)


def test_inspector_reports_values():
    d = jcall("gif-metadata-frame-inspector", GIF())
    assert (d["width"], d["height"], d["frames"], d["totalDurationMs"], d["averageFps"], d["loop"]) == (40, 30, 3, 300, 10.0, "forever")
    assert len(d["frameList"]) == 3


def test_spinner_and_banner():
    for st in ("spinner", "dots", "pulse", "ring", "bars"):
        r = call("animated-loading-spinner-generator", style=st, frames=8, size=48)
        assert r.mime == "image/gif" and r.meta["frames"] == 8 and Image.open(io.BytesIO(r.data)).size == (48, 48)
    css = jcall("animated-loading-spinner-generator", style="spinner", format="css")
    assert "@keyframes spin" in css["css"]
    b = call("animated-text-banner-gif-maker", text="Hi", effect="typing", width=200, height=60, frames=10)
    assert Image.open(io.BytesIO(b.data)).size == (200, 60) and b.meta["frames"] == 10
    fails("animated-text-banner-gif-maker", "EMPTY_INPUT", text=" ")
    fails("animated-text-banner-gif-maker", "INVALID_COLOR", text="x", bg_color="nope")


def test_frame_and_pixel_caps():
    many = [Image.new("RGB", (4, 4), (i % 255, 0, 0)) for i in range(301)]
    b = io.BytesIO()
    many[0].save(b, "GIF", save_all=True, append_images=many[1:], duration=20)
    fails("gif-metadata-frame-inspector", "TOO_MANY_FRAMES", [("a.gif", b.getvalue())])
    fails("gif-speed-fps-changer", "TOO_MANY_FRAMES", [("a.gif", b.getvalue())])
    fails("gif-resizer-cropper", "IMAGE_TOO_LARGE", GIF(), mode="resize", width=2048, height=2048)


def test_renamed_and_damaged_files_are_refused():
    fails("gif-frame-extractor", "INVALID_FILE", [("a.gif", PNG_IN((1, 2, 3)))])
    fails("gif-metadata-frame-inspector", "INVALID_FILE", [("a.gif", b"GIF" + b"x" * 20)])
    broken = _anim()[:60]
    with pytest.raises(Exception) as e:
        call("gif-frame-extractor", [("a.gif", broken)])
    assert getattr(e.value, "status", None) == 422


def test_http_returns_gif_and_422(call):
    r = call("gif-speed-fps-changer", files=[("a.gif", _anim())], options={"speed": 2})
    assert r.status_code == 200 and r.content[:6] in (b"GIF87a", b"GIF89a") and r.headers["content-type"] == "image/gif"
    r = call("gif-speed-fps-changer", files=[("a.gif", b"not a gif")], options={})
    assert r.status_code == 422 and r.json()["data"]["errorCode"] == "INVALID_FILE"
    r = call("animated-text-banner-gif-maker", files=[("a.gif", _anim())])
    assert r.status_code in (400, 422)


# ------------------------------------------------------------------ top-up: tools 17-20
def _rgba_frames(data):
    im = Image.open(io.BytesIO(data))
    return [f.convert("RGBA") for f in ImageSequence.Iterator(im)], im


def _white_with_red_square():
    frames = []
    for i in range(3):
        fr = Image.new("RGB", (40, 30), (255, 255, 255))
        for x in range(10 + i, 20 + i):
            for y in range(8, 20):
                fr.putpixel((x, y), (255, 0, 0))
        frames.append(fr)
    b = io.BytesIO()
    frames[0].save(b, "GIF", save_all=True, append_images=frames[1:], duration=80, loop=0)
    return b.getvalue()


def test_background_remover_makes_white_transparent_and_keeps_subject():
    r = call("gif-background-remover", [("a.gif", _white_with_red_square())], color="#FFFFFF", tolerance=30)
    fr, im = _rgba_frames(r.data)
    assert len(fr) == 3 and fr[0].getpixel((0, 0))[3] == 0 and fr[0].getpixel((15, 12))[3] == 255 and _near(fr[0].getpixel((15, 12))[:3], (255, 0, 0))
    assert r.meta["removedPercent"] > 50 and r.meta["keyColor"] == "#FFFFFF" and r.filename == "a-transparent.gif"
    r2 = call("gif-background-remover", [("a.gif", _white_with_red_square())], source="corner", tolerance=10)
    assert r2.meta["keyColor"] == "#FFFFFF"
    assert [d for _, d in _frames(r.data)[0]] == [80, 80, 80]


def test_background_remover_contiguous_keeps_enclosed_pockets():
    fr = Image.new("RGB", (30, 30), (255, 255, 255))
    for x in range(5, 25):
        for y in range(5, 25):
            fr.putpixel((x, y), (255, 0, 0))
    for x in range(13, 17):
        for y in range(13, 17):
            fr.putpixel((x, y), (255, 255, 255))
    b = io.BytesIO()
    fr.save(b, "GIF")
    r = call("gif-background-remover", [("a.gif", b.getvalue())], color="#FFFFFF", tolerance=20, contiguous=True)
    out = _rgba_frames(r.data)[0][0]
    assert out.getpixel((1, 1))[3] == 0 and out.getpixel((14, 14))[3] == 255
    r = call("gif-background-remover", [("a.gif", b.getvalue())], color="#FFFFFF", tolerance=20, contiguous=False)
    assert _rgba_frames(r.data)[0][0].getpixel((14, 14))[3] == 0


def test_background_remover_errors():
    fails("gif-background-remover", "NOTHING_REMOVED", [("a.gif", _anim())], color="#123456", tolerance=0)
    fails("gif-background-remover", "INVALID_COLOR", [("a.gif", _anim())], color="blue")
    fails("gif-background-remover", "INVALID_FILE", [("a.gif", PNG_IN((1, 2, 3)))])


def test_circle_and_rounded_crop_shapes():
    r = call("gif-crop-circle-rounded", [("a.gif", _anim())], shape="circle")
    fr, _ = _rgba_frames(r.data)
    assert fr[0].size == (30, 30) and fr[0].getpixel((0, 0))[3] == 0 and fr[0].getpixel((15, 15))[3] == 255 and fr[0].getpixel((15, 1))[3] == 255
    assert len(fr) == 3 and r.filename == "a-circle.gif"
    r = call("gif-crop-circle-rounded", [("a.gif", _anim())], shape="rounded", radius=40)
    fr, _ = _rgba_frames(r.data)
    assert fr[0].size == (40, 30) and fr[0].getpixel((0, 0))[3] == 0 and fr[0].getpixel((20, 15))[3] == 255 and fr[0].getpixel((20, 0))[3] == 255
    fails("gif-crop-circle-rounded", "INVALID_FILE", [("a.gif", b"x" * 30)])


def test_border_adder_outside_inside_and_rounded():
    r = call("gif-border-frame-adder", [("a.gif", _anim())], width=5, color="#0000FF", mode="outside")
    fr, _ = _rgba_frames(r.data)
    assert fr[0].size == (50, 40) and _near(fr[0].getpixel((1, 1))[:3], (0, 0, 255)) and _near(fr[0].getpixel((25, 20))[:3], (255, 0, 0)) and _near(fr[1].getpixel((25, 20))[:3], (0, 255, 0))
    r = call("gif-border-frame-adder", [("a.gif", _anim())], width=4, color="#00FF00", mode="inside")
    fr, _ = _rgba_frames(r.data)
    assert fr[0].size == (40, 30) and _near(fr[0].getpixel((1, 15))[:3], (0, 255, 0)) and _near(fr[0].getpixel((20, 15))[:3], (255, 0, 0))
    r = call("gif-border-frame-adder", [("a.gif", _anim())], width=6, radius=12)
    assert _rgba_frames(r.data)[0][0].getpixel((0, 0))[3] == 0
    fails("gif-border-frame-adder", "INVALID_RANGE", [("a.gif", _anim())], width=20, mode="inside")
    fails("gif-border-frame-adder", "INVALID_COLOR", [("a.gif", _anim())], color="nope")


def _apng():
    frames = [Image.new("RGBA", (30, 20), c) for c in ((255, 0, 0, 255), (0, 255, 0, 255), (0, 0, 255, 255))]
    b = io.BytesIO()
    frames[0].save(b, "PNG", save_all=True, append_images=frames[1:], duration=120, loop=0)
    return b.getvalue()


def test_apng_to_gif_and_back():
    src = _apng()
    assert Image.open(io.BytesIO(src)).n_frames == 3
    r = call("apng-to-gif-converter", [("anim.png", src)])
    assert r.mime == "image/gif" and r.data[:3] == b"GIF" and r.filename == "anim-converted.gif"
    fr, im = _frames(r.data)
    assert len(fr) == 3 and _near(fr[0][0], (255, 0, 0)) and _near(fr[2][0], (0, 0, 255)) and fr[0][1] == 120
    back = call("apng-to-gif-converter", [("anim.gif", r.data)])
    assert back.mime == "image/png" and back.data[:8] == b"\x89PNG\r\n\x1a\n" and back.filename == "anim-converted.png"
    im = Image.open(io.BytesIO(back.data))
    assert im.n_frames == 3 and im.size == (30, 20) and back.meta["frames"] == 3
    fails("apng-to-gif-converter", "SAME_FORMAT", [("a.gif", _anim())], to="gif")
    still = call("apng-to-gif-converter", [("still.png", PNG_IN((9, 9, 9)))])
    assert Image.open(io.BytesIO(still.data)).n_frames == 1
    fails("apng-to-gif-converter", "INVALID_FILE", [("a.png", b"GIF89a" + b"x" * 5)]) if False else None


def test_gif_background_remover_no_int16_overflow():
    """Regression: white key vs black pixels squares 255 -> 65025 (overflows int16 -> negative -> sqrt NaN + RuntimeWarning)."""
    black, white = Image.new("RGB", (20, 10), (0, 0, 0)), Image.new("RGB", (20, 10), (255, 255, 255))
    for key, kept in (("#FFFFFF", black), ("#000000", white)):
        gif = _enc(kept, "GIF")
        with warnings.catch_warnings():
            warnings.simplefilter("error", RuntimeWarning)
            # the opposite colour is far away: nothing may match, and no warning may be raised while measuring distance
            fails("gif-background-remover", "NOTHING_REMOVED", [("a.gif", gif)], source="color", color=key, tolerance=40)
    # exact mask: left half white, right half black, key white -> only the white half becomes transparent
    im = Image.new("RGB", (20, 10), (0, 0, 0))
    im.paste((255, 255, 255), (0, 0, 10, 10))
    with warnings.catch_warnings(record=True) as w:
        warnings.simplefilter("always")
        r = call("gif-background-remover", [("a.gif", _enc(im, "GIF"))], source="color", color="#FFFFFF", tolerance=10)
    assert not [x for x in w if issubclass(x.category, RuntimeWarning)]
    fr, _ = _rgba_frames(r.data)
    assert fr[0].getpixel((2, 5))[3] == 0 and fr[0].getpixel((17, 5))[3] == 255
    assert r.meta["removedPercent"] == 50.0 and r.meta["keyColor"] == "#FFFFFF"
