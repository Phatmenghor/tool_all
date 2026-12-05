"""Shared helpers for the 16 GIF & Animation Tools (gif_tools): frame loading with caps, GIF/WebP writing, colour reduction, drawing text.
Pillow + numpy only. Caps: 300 frames, 2048 px per side, 4 million pixels per frame."""
from __future__ import annotations

import io
import zipfile

from PIL import Image, ImageDraw, ImageFont, ImageSequence

from ..errors import ToolError
from . import xkit
from .xkit import err

MAX_FRAMES = 300
MAX_SIDE = 2048
MAX_FRAME_PX = 4_000_000
MIN_MS = 20
IMG_KINDS = ("png", "jpg", "webp", "gif")
FONT_PATHS = ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
              "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf")


def font(size: int):
    for p in FONT_PATHS:
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            continue
    try:
        return ImageFont.load_default(size)
    except TypeError:
        return ImageFont.load_default()


def hex_rgba(value: str, default=(0, 0, 0, 255)) -> tuple[int, int, int, int]:
    v = (value or "").strip().lstrip("#")
    if not v:
        return default
    if len(v) == 3:
        v = "".join(c * 2 for c in v)
    if len(v) not in (6, 8):
        raise err("INVALID_COLOR", f"'{value[:20]}' is not a colour. Use HEX like #FF8800.")
    try:
        vals = [int(v[i:i + 2], 16) for i in range(0, len(v), 2)]
    except ValueError:
        raise err("INVALID_COLOR", f"'{value[:20]}' is not a colour. Use HEX like #FF8800.") from None
    return (vals[0], vals[1], vals[2], vals[3] if len(vals) == 4 else 255)


def check_size(w: int, h: int):
    if w < 1 or h < 1 or w > MAX_SIDE or h > MAX_SIDE or w * h > MAX_FRAME_PX:
        raise err("IMAGE_TOO_LARGE", f"Frames can be at most {MAX_SIDE} px on a side and {MAX_FRAME_PX // 1_000_000} million pixels ({w}x{h} is too large).")


class Anim:
    def __init__(self, frames, durs, loop):
        self.frames, self.durs, self.loop = frames, durs, loop

    @property
    def size(self):
        return self.frames[0].size


def load_anim(data: bytes, max_frames: int = MAX_FRAMES) -> Anim:
    """All frames of a GIF / animated WebP / PNG / JPG as full RGBA pictures (disposal already applied) with their durations in ms."""
    try:
        im = Image.open(io.BytesIO(data))
        w, h = im.size
    except Exception:
        raise ToolError("INVALID_IMAGE", "The animation could not be read.", 422) from None
    check_size(w, h)
    n = getattr(im, "n_frames", 1)
    if n > max_frames:
        raise err("TOO_MANY_FRAMES", f"This animation has {n} frames. The limit is {max_frames}.")
    frames, durs = [], []
    try:
        for fr in ImageSequence.Iterator(im):
            frames.append(fr.convert("RGBA"))
            durs.append(max(MIN_MS, int(fr.info.get("duration", 100) or 100)))
    except Exception:
        raise ToolError("INVALID_IMAGE", "The animation is damaged.", 422) from None
    loop = im.info.get("loop")
    return Anim(frames, durs, loop)


def load_stills(files_in, max_side: int, fit: str = "contain", bg=(255, 255, 255, 0)):
    """Uploaded pictures (first frame of each) resized onto one common canvas size."""
    ims = []
    for name, data in files_in:
        im = xkit.open_img(data, MAX_FRAME_PX * 4)
        ims.append(im.convert("RGBA"))
    w0, h0 = ims[0].size
    scale = min(1.0, max_side / max(w0, h0))
    cw, ch = max(1, round(w0 * scale)), max(1, round(h0 * scale))
    check_size(cw, ch)
    out = []
    for im in ims:
        canvas = Image.new("RGBA", (cw, ch), bg)
        if fit == "stretch":
            canvas = im.resize((cw, ch), Image.LANCZOS)
        else:
            s = (max if fit == "cover" else min)(cw / im.width, ch / im.height)
            r = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
            canvas.alpha_composite(r.crop(((r.width - cw) // 2 if r.width > cw else 0, (r.height - ch) // 2 if r.height > ch else 0,
                                           (r.width - cw) // 2 + cw if r.width > cw else r.width, (r.height - ch) // 2 + ch if r.height > ch else r.height)),
                                   (max(0, (cw - r.width) // 2), max(0, (ch - r.height) // 2)))
        out.append(canvas)
    return out


def has_alpha(frames) -> bool:
    return any(fr.getchannel("A").getextrema()[0] < 255 for fr in frames)


def quantize(fr: Image.Image, colors: int, dither: bool) -> Image.Image:
    """RGBA frame -> palette frame with at most `colors` colours (one index is kept for transparency when the frame has holes)."""
    alpha = fr.getchannel("A")
    holes = alpha.getextrema()[0] < 128
    rgb = fr.convert("RGB")
    n = colors - 1 if holes else colors
    pal = rgb.quantize(max(2, n), method=Image.MEDIANCUT)
    p = rgb.quantize(palette=pal, dither=Image.FLOYDSTEINBERG if dither else Image.NONE) if True else pal
    if holes:
        idx = max(2, n)
        pal_data = (p.getpalette() or [])[:768]
        pal_data += [0] * (768 - len(pal_data))
        p.putpalette(pal_data)
        mask = alpha.point(lambda a: 255 if a < 128 else 0)
        p.paste(idx, mask=mask)
        p.info["transparency"] = idx
    return p


def palette_size(fr: Image.Image) -> int:
    try:
        return len(fr.getcolors(maxcolors=65536) or [])
    except Exception:
        return 0


def gif_bytes(frames, durs, loop=0, colors: int = 256, dither: bool = True, optimize: bool = True) -> bytes:
    """Frames (RGBA) -> animated GIF bytes. `loop` None = play once (no loop block), 0 = forever."""
    if not frames:
        raise err("NO_FRAMES", "There are no frames to save.")
    alpha = has_alpha(frames)
    if colors < 256 or alpha:
        pf = [quantize(f, colors, dither) for f in frames]
    else:
        pf = [f.convert("RGB").quantize(256, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG if dither else Image.NONE) for f in frames]
    buf = io.BytesIO()
    kw = {"save_all": True, "append_images": pf[1:], "duration": list(durs), "optimize": optimize, "disposal": 2 if alpha else 1}
    if loop is not None:
        kw["loop"] = int(loop)
    pf[0].save(buf, "GIF", **kw)
    return buf.getvalue()


def webp_bytes(frames, durs, loop=0, quality=80, lossless=False) -> bytes:
    buf = io.BytesIO()
    frames[0].save(buf, "WEBP", save_all=True, append_images=frames[1:], duration=list(durs), loop=int(loop or 0), quality=int(quality), lossless=bool(lossless), method=4)
    return buf.getvalue()


def zip_bytes(members: list[tuple[str, bytes]]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for n, d in members:
            z.writestr(n, d)
    return buf.getvalue()


def parse_frame_list(spec: str, n: int) -> list[int]:
    spec = (spec or "all").strip().lower()
    if spec in ("", "all", "*"):
        return list(range(n))
    out: list[int] = []
    for part in spec.replace(" ", "").split(","):
        if not part:
            continue
        try:
            if "-" in part:
                a, b = part.split("-", 1)
                lo, hi = int(a), int(b)
            else:
                lo = hi = int(part)
        except ValueError:
            raise err("INVALID_RANGE", f"'{part[:20]}' is not a frame number or range such as 3-7.") from None
        if lo < 1 or hi < lo or hi > n:
            raise err("INVALID_RANGE", f"Frame numbers must be between 1 and {n} (this animation has {n} frames).")
        out.extend(range(lo - 1, hi))
    seen: set[int] = set()
    return [i for i in out if not (i in seen or seen.add(i))]


def encode_png(im: Image.Image) -> bytes:
    b = io.BytesIO()
    im.save(b, "PNG", optimize=True)
    return b.getvalue()


def text_size(draw: ImageDraw.ImageDraw, text: str, f) -> tuple[int, int]:
    l, t, r, b = draw.textbbox((0, 0), text, font=f)
    return r - l, b - t
