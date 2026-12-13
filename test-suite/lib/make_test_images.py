"""Build test-images/: one ready-made input per image tool (and per GIF & animation tool), plus a README guide.

Every file is drawn here (no third-party pictures), so the set is free to share and commit.
Run it inside the worker image, which has Pillow + HEIC support and fonts:

    docker run --rm --user "$(id -u):$(id -g)" -v "$PWD":/w -w /w --entrypoint python \
        shadowtools-worker:latest test-suite/lib/make_test_images.py

It rewrites test-images/ from scratch each time.
"""
from __future__ import annotations

import base64
import io
import math
import random
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

try:
    import pillow_heif

    pillow_heif.register_heif_opener()
    HEIF = True
except Exception:  # pragma: no cover - only without pillow-heif
    HEIF = False

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "test-images"
IMG = OUT / "image-tools"
GIF = OUT / "gif-animation-tools"
NEG = OUT / "negative-tests"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
random.seed(7)


def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT, size)


# --------------------------------------------------------------------------------------------- drawing helpers

def scene(w: int, h: int, label: str = "", *, noise: float = 0.10, night: bool = False) -> Image.Image:
    """A colourful landscape: sky gradient, sun, hills, a house and a label. Noise makes it photo-like."""
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    top, bottom = ((18, 24, 64), (70, 60, 120)) if night else ((56, 132, 230), (190, 225, 255))
    for y in range(h):
        t = y / max(1, h - 1)
        d.line([(0, y), (w, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    s = min(w, h)
    d.ellipse([w * 0.72, h * 0.10, w * 0.72 + s * 0.18, h * 0.10 + s * 0.18], fill=(250, 245, 200) if night else (255, 200, 40))
    d.polygon([(0, h * 0.62), (w * 0.25, h * 0.45), (w * 0.55, h * 0.64), (w, h * 0.50), (w, h), (0, h)], fill=(46, 139, 87))
    d.polygon([(0, h * 0.78), (w * 0.40, h * 0.66), (w * 0.80, h * 0.80), (w, h * 0.72), (w, h), (0, h)], fill=(34, 110, 60))
    hx, hy, hw = w * 0.14, h * 0.58, s * 0.22
    d.rectangle([hx, hy, hx + hw, hy + hw * 0.75], fill=(200, 70, 60))
    d.polygon([(hx - hw * 0.1, hy), (hx + hw / 2, hy - hw * 0.45), (hx + hw * 1.1, hy)], fill=(120, 40, 40))
    d.rectangle([hx + hw * 0.40, hy + hw * 0.35, hx + hw * 0.60, hy + hw * 0.75], fill=(90, 50, 30))
    d.rectangle([hx + hw * 0.10, hy + hw * 0.15, hx + hw * 0.30, hy + hw * 0.32], fill=(250, 240, 170))
    if label:
        f = font(max(14, int(s * 0.075)))
        d.text((w / 2, h * 0.30), label, font=f, fill="white", anchor="mm", stroke_width=max(1, int(s * 0.006)), stroke_fill=(20, 20, 40))
    if noise:
        grain = Image.effect_noise((w, h), 60).convert("RGB")
        img = Image.blend(img, grain, noise)
    return img


def logo(size: int = 512, *, bg=None, margin: float = 0.0) -> Image.Image:
    """A square app-style logo (rounded tile with an 'S'). bg=None gives a transparent background."""
    img = Image.new("RGBA", (size, size), bg if bg else (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    m = int(size * margin)
    inner = size - 2 * m
    d.rounded_rectangle([m, m, size - m - 1, size - m - 1], radius=int(inner * 0.22), fill=(37, 99, 235))
    d.ellipse([m + inner * 0.62, m + inner * 0.10, m + inner * 0.90, m + inner * 0.38], fill=(250, 204, 21))
    d.text((size / 2, size / 2 + inner * 0.03), "S", font=font(int(inner * 0.62)), fill="white", anchor="mm")
    return img


def grid_photo(w: int, h: int, step: int, label: str) -> Image.Image:
    """Scene with a labelled pixel grid, so crops and blurred regions can be checked by eye."""
    img = scene(w, h, label, noise=0.05)
    d = ImageDraw.Draw(img)
    f = font(14)
    for x in range(0, w, step):
        d.line([(x, 0), (x, h)], fill=(255, 255, 255), width=1)
        d.text((x + 3, 3), str(x), font=f, fill="white", stroke_width=1, stroke_fill="black")
    for y in range(step, h, step):
        d.line([(0, y), (w, y)], fill=(255, 255, 255), width=1)
        d.text((3, y + 3), str(y), font=f, fill="white", stroke_width=1, stroke_fill="black")
    return img


def frames(n: int, size=(240, 180), *, bg=(30, 41, 59), transparent=False, numbered=True, colorful=False) -> list[Image.Image]:
    """Animation frames: a ball moving left to right with the frame number."""
    out = []
    w, h = size
    for i in range(n):
        if colorful:
            im = Image.new("RGB", size)
            d = ImageDraw.Draw(im)
            for x in range(w):
                hue = (x / w + i / n) % 1.0
                r, g, b = (int(255 * (0.5 + 0.5 * math.sin(2 * math.pi * (hue + k / 3)))) for k in range(3))
                d.line([(x, 0), (x, h)], fill=(r, g, b))
        else:
            im = Image.new("RGBA" if transparent else "RGB", size, (0, 0, 0, 0) if transparent else bg)
            d = ImageDraw.Draw(im)
        r = h * 0.18
        cx = r + (w - 2 * r) * (i / max(1, n - 1))
        cy = h * 0.55 + math.sin(i / max(1, n - 1) * math.pi) * -h * 0.25
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(250, 204, 21), outline=(120, 80, 0), width=3)
        if numbered:
            d.text((w - 10, 10), f"{i + 1}/{n}", font=font(int(h * 0.14)), fill="white", anchor="ra", stroke_width=2, stroke_fill="black")
        out.append(im)
    return out


def save_gif(path: Path, fr: list[Image.Image], durations, loop=0, transparent=False):
    if transparent:
        conv = []
        for f in fr:
            p = f.convert("RGBA")
            alpha = p.getchannel("A")
            q = p.convert("RGB").convert("P", palette=Image.ADAPTIVE, colors=255)
            q.paste(255, mask=Image.eval(alpha, lambda a: 255 if a < 128 else 0))
            q.info["transparency"] = 255
            conv.append(q)
        conv[0].save(path, save_all=True, append_images=conv[1:], duration=durations, loop=loop, transparency=255, disposal=2)
    else:
        fr[0].save(path, save_all=True, append_images=fr[1:], duration=durations, loop=loop, disposal=2)


def with_exif(img: Image.Image, *, orientation: int | None = None, gps: bool = True) -> bytes:
    """JPEG bytes with camera EXIF, a capture date and (optionally) a GPS position."""
    exif = Image.Exif()
    exif[0x010F] = "ShadowTools TestCam"  # Make
    exif[0x0110] = "STC-1 Mark II"  # Model
    exif[0x0131] = "ShadowTools test-image generator"  # Software
    exif[0x0132] = "2026:12:13 09:30:00"  # DateTime
    exif[0x013B] = "ShadowTools QA"  # Artist
    exif[0x8298] = "(c) ShadowTools test file"  # Copyright
    if orientation:
        exif[0x0112] = orientation
    sub = exif.get_ifd(0x8769)
    sub[0x9003] = "2026:12:13 09:30:00"  # DateTimeOriginal
    sub[0x829D] = 2.8  # FNumber
    sub[0x8827] = 200  # ISO
    sub[0x920A] = 35.0  # FocalLength
    if gps:
        g = exif.get_ifd(0x8825)
        g[1], g[2] = "N", (11.0, 33.0, 30.0)  # Phnom Penh area
        g[3], g[4] = "E", (104.0, 55.0, 12.0)
    buf = io.BytesIO()
    img.convert("RGB").save(buf, "JPEG", quality=92, exif=exif, dpi=(300, 300))
    return buf.getvalue()


# --------------------------------------------------------------------------------------------- the guide

ROWS: dict[str, list[tuple[str, str, str, str]]] = {"image-tools": [], "gif-animation-tools": []}


def note(category: str, slug: str, files: str, try_: str, expect: str) -> None:
    ROWS[category].append((slug, files, try_, expect))


def put(folder: Path, name: str, img: Image.Image | None = None, *, data: bytes | None = None, **save) -> str:
    path = folder / name
    if data is not None:
        path.write_bytes(data)
    else:
        img.save(path, **save)
    return name


# --------------------------------------------------------------------------------------------- image tools

def build_image_tools() -> None:
    I = IMG
    c = "image-tools"

    # converters
    f = put(I, "jpg-to-png.jpg", scene(1200, 800, "JPG to PNG"), quality=90)
    note(c, "jpg-to-png", f, "Defaults", "A .png of the same size (1200×800).")

    f = put(I, "png-to-jpg.png", logo(600))
    note(c, "png-to-jpg", f, "Background: white, then black", "Transparent corners become the chosen background colour.")

    an = frames(6, (320, 240))
    an[0].save(I / "webp-to-png.webp", save_all=True, append_images=an[1:], duration=200, loop=0)
    note(c, "webp-to-png", "webp-to-png.webp", "Frames: first, then all", "Animated WebP (6 frames): one PNG, or a ZIP of 6 PNGs.")

    f = put(I, "webp-to-jpg.webp", scene(1200, 800, "WebP to JPG"), quality=85)
    note(c, "webp-to-jpg", f, "Quality 80", "A .jpg of the same size.")

    f = put(I, "png-to-webp.png", scene(1200, 800, "PNG to WebP", noise=0.04))
    note(c, "png-to-webp", f, "Quality 80, then Lossless", "A much smaller .webp; lossless is larger but pixel-exact.")

    f = put(I, "jpg-to-webp.jpg", scene(1200, 800, "JPG to WebP"), quality=92)
    note(c, "jpg-to-webp", f, "Quality 75", "A smaller .webp, same size.")

    f = put(I, "bmp-to-png.bmp", scene(800, 600, "BMP to PNG", noise=0))
    note(c, "bmp-to-png", f, "Defaults", "A .png far smaller than the 1.4 MB BMP.")
    f = put(I, "bmp-to-jpg.bmp", scene(800, 600, "BMP to JPG", noise=0))
    note(c, "bmp-to-jpg", f, "Quality 85", "A small .jpg.")

    pages = [scene(800, 600, f"TIFF page {i}", noise=0.03) for i in (1, 2, 3)]
    pages[0].save(I / "tiff-to-png.tiff", save_all=True, append_images=pages[1:], compression="tiff_lzw")
    note(c, "tiff-to-png", "tiff-to-png.tiff", "Frames: first, then all", "3-page TIFF: page 1 only, or a ZIP of 3 PNGs.")
    pages[0].save(I / "tiff-to-jpg.tiff", save_all=True, append_images=pages[1:], compression="tiff_lzw")
    note(c, "tiff-to-jpg", "tiff-to-jpg.tiff", "Frames: all", "A ZIP of 3 JPGs, labelled page 1–3.")

    save_gif(I / "gif-to-png.gif", frames(8, (320, 240)), 120)
    note(c, "gif-to-png", "gif-to-png.gif", "Frames: first, then all", "8-frame GIF: one PNG, or a ZIP of 8.")
    save_gif(I / "gif-to-jpg.gif", frames(8, (320, 240), transparent=True), 120, transparent=True)
    note(c, "gif-to-jpg", "gif-to-jpg.gif", "Background: white; Frames: all", "Transparent GIF: the background is filled with the chosen colour.")

    if HEIF:
        put(I, "heic-to-jpg.heic", scene(1600, 1200, "HEIC to JPG"), quality=80)
        put(I, "heic-to-png.heic", scene(1200, 900, "HEIC to PNG"), quality=80)
    else:
        shutil.copy(ROOT / "test-suite/fixtures/img/sample.heic", I / "heic-to-jpg.heic")
        shutil.copy(ROOT / "test-suite/fixtures/img/sample.heic", I / "heic-to-png.heic")
    note(c, "heic-to-jpg", "heic-to-jpg.heic", "Quality 90 (runs on the server)", "A 1600×1200 .jpg (the iPhone photo format).")
    note(c, "heic-to-png", "heic-to-png.heic", "Defaults (runs on the server)", "A 1200×900 .png.")

    svg = """<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563eb"/><stop offset="1" stop-color="#9333ea"/></linearGradient></defs>
  <rect x="20" y="20" width="360" height="260" rx="40" fill="url(#g)"/>
  <circle cx="300" cy="90" r="40" fill="#facc15"/>
  <path d="M60 240 L150 130 L220 210 L270 160 L340 240 Z" fill="#22c55e"/>
  <text x="200" y="275" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="#fff" text-anchor="middle">SVG test</text>
</svg>
"""
    (I / "svg-to-png.svg").write_text(svg)
    (I / "svg-to-jpg.svg").write_text(svg)
    note(c, "svg-to-png", "svg-to-png.svg", "Width 1600", "A sharp 1600×1200 PNG with transparent corners.")
    note(c, "svg-to-jpg", "svg-to-jpg.svg", "Width 800, background white", "An 800×600 JPG, corners white.")

    f = put(I, "ico-converter.png", logo(512))
    note(c, "ico-converter", f, "Sizes 16, 32, 48, 256", "A .ico holding each chosen size.")
    lg = logo(256)
    lg.save(I / "ico-to-png.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    note(c, "ico-to-png", "ico-to-png.ico", "Size: largest; then All sizes", "One 256×256 PNG, or a ZIP of 6 sizes (16–256).")

    small = logo(96)
    f = put(I, "image-to-base64.png", small)
    note(c, "image-to-base64", f, "Style: data URL, then raw", "Text starting with data:image/png;base64,… (copy button works).")
    b = io.BytesIO()
    small.save(b, "PNG")
    (I / "base64-to-image.txt").write_text("data:image/png;base64," + base64.b64encode(b.getvalue()).decode() + "\n")
    note(c, "base64-to-image", "base64-to-image.txt (open it, copy the text, paste into the tool)", "Paste the whole line; Format: PNG", "The 96×96 blue 'S' logo.")

    # compression
    put(I, "compress-image.jpg", scene(3000, 2000, "Compress me", noise=0.14), quality=98)
    put(I, "compress-image-2.png", scene(1600, 1000, "Compress PNG", noise=0.05))
    put(I, "compress-image-3.webp", scene(1600, 1000, "Compress WebP"), quality=100)
    note(c, "compress-image", "compress-image.jpg, compress-image-2.png, compress-image-3.webp (all 3 together)", "Quality 70, Max width 1600",
         "3 results, each clearly smaller; the 3000 px photo becomes 1600 px wide.")
    put(I, "compress-jpg.jpg", scene(3000, 2000, "Compress JPG", noise=0.14), quality=98)
    note(c, "compress-jpg", "compress-jpg.jpg", "Target 300 KB, Progressive on", "About 300 KB or less, still sharp.")
    put(I, "compress-png.png", scene(1600, 1000, "Compress PNG", noise=0.06))
    note(c, "compress-png", "compress-png.png", "Colours 128", "A much smaller PNG with slight banding.")
    put(I, "compress-webp.webp", scene(1600, 1000, "Compress WebP"), lossless=True)
    note(c, "compress-webp", "compress-webp.webp", "Quality 70 (not lossless)", "Large lossless WebP becomes a small lossy one.")
    put(I, "optimize-image-for-web.png", scene(2400, 1600, "Optimize for web", noise=0.08))
    note(c, "optimize-image-for-web", "optimize-image-for-web.png", "Format WebP, Quality 80, Max width 1200", "A 1200×800 WebP, a fraction of the size.")

    # size & shape
    put(I, "resize-image.jpg", grid_photo(3000, 2000, 250, "Resize 3000×2000"), quality=88)
    note(c, "resize-image", "resize-image.jpg", "Width 800 + keep aspect; then Percent 25", "800×533, then 750×500.")
    for i, (ext, kw) in enumerate([("jpg", {"quality": 88}), ("png", {}), ("webp", {"quality": 85}), ("bmp", {}), ("gif", {})], 1):
        im = scene(1800 - i * 150, 1200 - i * 80, f"Bulk {i}", noise=0.0 if ext in ("gif", "bmp") else 0.08)
        put(I, f"bulk-resize-images-{i}.{ext}", im, **kw)
    note(c, "bulk-resize-images", "bulk-resize-images-1 … -5 (5 files, mixed formats; add all)", "Width 600 + keep aspect",
         "5 results, each 600 px wide; Download all gives a ZIP.")
    put(I, "crop-image.jpg", grid_photo(1200, 800, 100, "Crop me"), quality=90)
    note(c, "crop-image", "crop-image.jpg (grid lines every 100 px)", "x 200, y 100, width 600, height 400",
         "600×400 whose top-left grid label reads 200 / 100.")
    put(I, "aspect-ratio-cropper.jpg", grid_photo(1920, 1080, 120, "16:9 to square"), quality=90)
    note(c, "aspect-ratio-cropper", "aspect-ratio-cropper.jpg", "Ratio 1:1, anchor centre; then 4:5", "1080×1080 centre crop; then 864×1080.")
    arrow = scene(1000, 700, "UP is this way ↑", noise=0.04)
    put(I, "rotate-image.png", arrow)
    note(c, "rotate-image", "rotate-image.png", "Angle 90; then 30 with Transparent", "Turned on its side; 30° shows transparent corners.")
    put(I, "flip-image.png", scene(1000, 700, "FLIP → TEST", noise=0.04))
    note(c, "flip-image", "flip-image.png", "Horizontal, then Vertical", "Text mirrored left–right, then upside down.")
    upright = scene(800, 1200, "Auto-orient", noise=0.05)
    put(I, "auto-orient-image.jpg", data=with_exif(upright.rotate(90, expand=True), orientation=6, gps=False))
    note(c, "auto-orient-image", "auto-orient-image.jpg (stored sideways + EXIF Orientation 6)", "Defaults",
         "An upright 800×1200 photo whose file has no orientation flag left.")
    tilted = scene(1400, 1000, "Straighten me", noise=0.05).rotate(-7, resample=Image.BICUBIC, expand=False, fillcolor=(255, 255, 255))
    put(I, "straighten-image.jpg", tilted, quality=90)
    note(c, "straighten-image", "straighten-image.jpg (tilted 7°)", "Angle 7, Crop on", "The horizon and text are level again, white corners cropped away.")
    put(I, "add-image-border.jpg", scene(1000, 700, "Border"), quality=90)
    note(c, "add-image-border", "add-image-border.jpg", "Width 40, colour #2563eb", "A blue frame; image grows to 1080×780.")
    put(I, "pad-image-to-square.jpg", scene(1600, 900, "Wide 16:9"), quality=90)
    note(c, "pad-image-to-square", "pad-image-to-square.jpg (1600×900)", "Size 1600, background white; then Transparent", "A 1600×1600 square with bars above and below.")
    canvas = Image.new("RGB", (1400, 1000), "white")
    canvas.paste(logo(300, bg=(255, 255, 255)).convert("RGB"), (520, 330))
    put(I, "trim-image-whitespace.png", canvas)
    note(c, "trim-image-whitespace", "trim-image-whitespace.png (logo in a big white margin)", "Tolerance 10, Padding 0", "About 300×300: just the logo.")
    put(I, "round-image-corners.jpg", scene(1000, 1000, "Round"), quality=90)
    note(c, "round-image-corners", "round-image-corners.jpg", "Radius 120; then shape Circle", "Rounded PNG with transparent corners; then a circle.")

    # colour & filters
    put(I, "grayscale-image.jpg", scene(1200, 800, "Colour to grey"), quality=90)
    note(c, "grayscale-image", "grayscale-image.jpg", "Strength 100", "Fully grey.")
    put(I, "black-and-white-image.jpg", scene(1200, 800, "Black & white"), quality=90)
    note(c, "black-and-white-image", "black-and-white-image.jpg", "Threshold 128; then Dither on", "Pure black and white; dither gives a dotted look.")
    put(I, "invert-image-colors.png", scene(1000, 700, "Invert", noise=0.03))
    note(c, "invert-image-colors", "invert-image-colors.png", "Strength 100", "Blue sky turns orange, white text turns black.")
    put(I, "sepia-filter.jpg", scene(1200, 800, "Sepia"), quality=90)
    note(c, "sepia-filter", "sepia-filter.jpg", "Strength 100", "Warm brown old-photo tone.")
    put(I, "blur-image.jpg", grid_photo(1200, 800, 100, "Blur me"), quality=92)
    note(c, "blur-image", "blur-image.jpg (sharp grid)", "Radius 8, Gaussian", "Grid lines become soft.")
    put(I, "sharpen-image.jpg", grid_photo(1200, 800, 100, "Sharpen me").filter(ImageFilter.GaussianBlur(2.2)), quality=92)
    note(c, "sharpen-image", "sharpen-image.jpg (slightly blurry)", "Amount 150, Radius 2", "Text and grid edges visibly crisper.")
    dull = ImageOps.autocontrast(scene(1200, 800, "Low contrast"), cutoff=0)
    dull = Image.blend(dull, Image.new("RGB", dull.size, (128, 128, 128)), 0.55)
    put(I, "adjust-brightness-contrast.jpg", dull, quality=90)
    note(c, "adjust-brightness-contrast", "adjust-brightness-contrast.jpg (flat, grey-ish)", "Contrast +40, Brightness +10", "Colours pop, sky and hills separate clearly.")
    put(I, "adjust-saturation-hue.jpg", scene(1200, 800, "Saturation & hue"), quality=90)
    note(c, "adjust-saturation-hue", "adjust-saturation-hue.jpg", "Saturation +50; then Hue 120", "Stronger colours; then shifted (sky goes green/pink).")
    dark = Image.eval(scene(1200, 800, "Too dark"), lambda v: int(255 * (v / 255) ** 2.4))
    put(I, "gamma-correction.jpg", dark, quality=90)
    note(c, "gamma-correction", "gamma-correction.jpg (very dark)", "Gamma 2.2", "Shadows lift and the scene becomes readable.")
    put(I, "pixelate-image.jpg", scene(1200, 800, "Pixelate"), quality=90)
    note(c, "pixelate-image", "pixelate-image.jpg", "Block 24", "Big square blocks.")
    put(I, "vignette-filter.jpg", scene(1200, 800, "Vignette", noise=0.04), quality=90)
    note(c, "vignette-filter", "vignette-filter.jpg", "Strength 70, Size 60", "Corners darken, centre stays bright.")
    put(I, "duotone-filter.jpg", scene(1200, 800, "Duotone"), quality=90)
    note(c, "duotone-filter", "duotone-filter.jpg", "Dark #1e3a8a, Light #fbbf24", "Only blue-to-yellow tones remain.")

    # text, privacy
    put(I, "watermark-image.jpg", scene(1600, 1000, ""), quality=90)
    note(c, "watermark-image", "watermark-image.jpg", "Text 'SAMPLE', layout Tiled, opacity 30, angle -30", "Faint repeated diagonal 'SAMPLE' across the photo.")
    put(I, "add-text-to-image.jpg", scene(1600, 1000, ""), quality=90)
    note(c, "add-text-to-image", "add-text-to-image.jpg", "Text 'Hello Shadow', bottom centre, size 72, outline on", "Big outlined caption near the bottom.")
    plate = grid_photo(1200, 800, 100, "")
    dp = ImageDraw.Draw(plate)
    dp.rounded_rectangle([700, 500, 1000, 600], radius=10, fill=(250, 250, 250), outline=(20, 20, 20), width=4)
    dp.text((850, 550), "2AB-1234", font=font(52), fill=(20, 20, 20), anchor="mm")
    put(I, "blur-image-region.jpg", plate, quality=92)
    note(c, "blur-image-region", "blur-image-region.jpg (fake licence plate at x 700, y 500, 300×100)", "x 700, y 500, width 300, height 100, style Blur",
         "Only the plate is unreadable; the rest stays sharp.")
    put(I, "strip-image-metadata.jpg", data=with_exif(scene(1200, 800, "Has GPS + camera EXIF")))
    note(c, "strip-image-metadata", "strip-image-metadata.jpg (camera, date, GPS)", "Defaults",
         "Run the result through Image Metadata Viewer: no camera, date or GPS left.")
    put(I, "image-metadata-viewer.jpg", data=with_exif(scene(1200, 800, "Read my EXIF")))
    note(c, "image-metadata-viewer", "image-metadata-viewer.jpg", "Defaults",
         "Make 'ShadowTools TestCam', Model 'STC-1 Mark II', 2026-12-13 09:30, f/2.8, ISO 200, 35 mm, GPS 11° 33′ 30″ N, 104° 55′ 12″ E, 300 DPI.")
    put(I, "change-image-dpi.jpg", scene(1200, 800, "72 DPI"), quality=90, dpi=(72, 72))
    note(c, "change-image-dpi", "change-image-dpi.jpg (72 DPI)", "DPI 300", "Same pixels; metadata viewer now shows 300 DPI.")

    # combine & split
    for i, colour in enumerate([(220, 38, 38), (22, 163, 74), (37, 99, 235)], 1):
        im = scene(800, 600, f"Part {i}", noise=0.03)
        ImageDraw.Draw(im).rectangle([0, 0, 799, 599], outline=colour, width=16)
        put(I, f"merge-images-{i}.png", im)
    note(c, "merge-images", "merge-images-1 … -3 (add all 3)", "Direction horizontal, gap 20; then vertical",
         "One 2440×600 strip (red, green, blue frames in order); vertical gives 800×1840.")
    for i in range(1, 7):
        w, h = [(900, 600), (600, 900), (800, 800), (1000, 600), (700, 1000), (900, 900)][i - 1]
        put(I, f"image-collage-maker-{i}.jpg", scene(w, h, f"Photo {i}", night=i % 2 == 0), quality=88)
    note(c, "image-collage-maker", "image-collage-maker-1 … -6 (add all 6, mixed shapes)", "Columns 3, cell 400, gap 12, mode Cover",
         "A 3×2 collage, every photo filling its cell.")
    tiles = Image.new("RGB", (900, 900))
    dt = ImageDraw.Draw(tiles)
    for r in range(3):
        for col in range(3):
            n = r * 3 + col + 1
            dt.rectangle([col * 300, r * 300, col * 300 + 299, r * 300 + 299], fill=(40 + n * 22, 90 + (n * 37) % 150, 200 - n * 15))
            dt.text((col * 300 + 150, r * 300 + 150), str(n), font=font(150), fill="white", anchor="mm", stroke_width=4, stroke_fill="black")
    put(I, "split-image-grid.jpg", tiles, quality=92)
    note(c, "split-image-grid", "split-image-grid.jpg (tiles numbered 1–9)", "Columns 3, Rows 3", "A ZIP of 9 tiles, 300×300 each, numbered 1–9 in order.")
    put(I, "favicon-generator.png", logo(512))
    note(c, "favicon-generator", "favicon-generator.png", "Rounded on", "A ZIP with favicon.ico, PNG sizes and an HTML snippet.")
    pal = Image.new("RGB", (1000, 400))
    dpal = ImageDraw.Draw(pal)
    swatches = ["#E63946", "#F1FAEE", "#A8DADC", "#457B9D", "#1D3557"]
    for i, hx in enumerate(swatches):
        dpal.rectangle([i * 200, 0, i * 200 + 199, 399], fill=hx)
    put(I, "color-palette-extractor.png", pal)
    note(c, "color-palette-extractor", "color-palette-extractor.png (5 flat colour bands)", "Colours 5", "Exactly " + ", ".join(swatches) + " (±1).")


# --------------------------------------------------------------------------------------------- GIF & animation tools

def build_gif_tools() -> None:
    G = GIF
    c = "gif-animation-tools"
    for i, fr in enumerate(frames(5, (480, 360), colorful=False), 1):
        put(G, f"gif-maker-from-images-{i}.png", fr)
    note(c, "gif-maker-from-images", "gif-maker-from-images-1 … -5 (add all 5, in order)", "FPS 5, loop forever", "A looping GIF of the ball moving 1/5 → 5/5.")
    for i, fr in enumerate(frames(5, (480, 360), bg=(88, 28, 135)), 1):
        put(G, f"animated-webp-maker-{i}.png", fr)
    note(c, "animated-webp-maker", "animated-webp-maker-1 … -5 (add all 5)", "FPS 5, quality 80 (runs on the server)", "An animated .webp with 5 frames.")

    big = frames(24, (480, 360), colorful=True)
    big = big + big[-1:] * 6  # duplicate frames for the optimizer to drop
    save_gif(G / "gif-optimizer-compressor.gif", big, 80)
    note(c, "gif-optimizer-compressor", "gif-optimizer-compressor.gif (30 frames, many colours, 6 duplicates)", "Colours 64, dedupe on, scale 75",
         "Clearly smaller; duplicate frames merged.")
    save_gif(G / "gif-resizer-cropper.gif", frames(10, (640, 480)), 100)
    note(c, "gif-resizer-cropper", "gif-resizer-cropper.gif (640×480)", "Mode resize, width 320; then crop 100,100,300,200", "320×240 animation; then a 300×200 crop.")
    save_gif(G / "gif-frame-extractor.gif", frames(10, (320, 240)), 150)
    note(c, "gif-frame-extractor", "gif-frame-extractor.gif (frames numbered 1/10 … 10/10)", "Frames: all; then '2,5'", "ZIP of 10 PNGs; then just frames 2 and 5.")
    save_gif(G / "gif-speed-fps-changer.gif", frames(12, (320, 240)), 200)
    note(c, "gif-speed-fps-changer", "gif-speed-fps-changer.gif (slow, 200 ms/frame)", "Speed 2×", "Plays twice as fast (100 ms/frame).")
    save_gif(G / "gif-reverse-boomerang-maker.gif", frames(10, (320, 240)), 120)
    note(c, "gif-reverse-boomerang-maker", "gif-reverse-boomerang-maker.gif", "Mode reverse; then boomerang", "Counts 10→1; boomerang goes 1→10→1.")
    arrow = []
    for fr in frames(8, (320, 240)):
        ImageDraw.Draw(fr).text((20, 20), "TOP ↑", font=font(30), fill="white")
        arrow.append(fr)
    save_gif(G / "gif-rotate-flip-editor.gif", arrow, 120)
    note(c, "gif-rotate-flip-editor", "gif-rotate-flip-editor.gif ('TOP ↑' label)", "Rotate 90; then flip horizontal", "Label on its side; then mirrored.")
    save_gif(G / "gif-loop-delay-editor.gif", frames(8, (320, 240)), 100, loop=1)
    note(c, "gif-loop-delay-editor", "gif-loop-delay-editor.gif (plays once)", "Loop forever, delay 300 ms, hold last 1500 ms", "Loops forever, slower, pauses on the last frame.")
    save_gif(G / "gif-to-sprite-sheet.gif", frames(8, (160, 120)), 100)
    note(c, "gif-to-sprite-sheet", "gif-to-sprite-sheet.gif (8 frames, 160×120)", "Columns 4, padding 0", "A 640×240 PNG: 4×2 frames in order.")
    fr8 = frames(8, (160, 120))
    sheet = Image.new("RGB", (640, 240))
    for i, fr in enumerate(fr8):
        sheet.paste(fr, ((i % 4) * 160, (i // 4) * 120))
    put(G, "sprite-sheet-to-gif.png", sheet)
    note(c, "sprite-sheet-to-gif", "sprite-sheet-to-gif.png (4 columns × 2 rows, 160×120 each)", "Columns 4, Rows 2, frames 8, FPS 8", "A smooth 8-frame GIF counting 1/8 → 8/8.")
    save_gif(G / "gif-text-watermark-overlay.gif", frames(10, (480, 360)), 100)
    note(c, "gif-text-watermark-overlay", "gif-text-watermark-overlay.gif", "Text '@shadowtools', bottom right, opacity 70", "Text stays on every frame.")
    save_gif(G / "gif-color-palette-reducer.gif", frames(12, (480, 360), colorful=True), 100)
    note(c, "gif-color-palette-reducer", "gif-color-palette-reducer.gif (rainbow)", "Colours 8, dither on; then off", "Visible banding; smaller file.")
    varied = frames(6, (320, 240))
    save_gif(G / "gif-metadata-frame-inspector.gif", varied, [100, 200, 300, 400, 500, 1000], loop=3)
    note(c, "gif-metadata-frame-inspector", "gif-metadata-frame-inspector.gif", "Defaults",
         "320×240, 6 frames, delays 100/200/300/400/500/1000 ms (2.5 s total), loop count 3.")
    save_gif(G / "gif-background-remover.gif", frames(10, (320, 240), bg=(0, 255, 0)), 100)
    note(c, "gif-background-remover", "gif-background-remover.gif (solid green #00FF00 background)", "Source colour, #00FF00, tolerance 20",
         "Green becomes transparent; the ball stays.")
    save_gif(G / "gif-crop-circle-rounded.gif", frames(10, (300, 300)), 100)
    note(c, "gif-crop-circle-rounded", "gif-crop-circle-rounded.gif (square)", "Shape circle; then rounded radius 40", "Circular animation; then rounded corners.")
    save_gif(G / "gif-border-frame-adder.gif", frames(10, (320, 240)), 100)
    note(c, "gif-border-frame-adder", "gif-border-frame-adder.gif", "Width 12, colour #facc15", "Yellow frame on every frame.")
    apng = frames(8, (320, 240), transparent=True)
    apng[0].save(G / "apng-to-gif-converter.apng", format="PNG", save_all=True, append_images=apng[1:], duration=120, loop=0)
    note(c, "apng-to-gif-converter", "apng-to-gif-converter.apng (animated PNG, transparent)", "To GIF, colours 256", "An 8-frame GIF keeping the transparent background.")
    note(c, "animated-loading-spinner-generator", "(no file needed)", "Style dots, size 64, colour #2563eb, format GIF", "A small looping spinner.")
    note(c, "animated-text-banner-gif-maker", "(no file needed)", "Text 'Grand opening', effect scroll", "A banner GIF with moving text.")


# --------------------------------------------------------------------------------------------- negative tests

def build_negative() -> None:
    (NEG / "empty.png").write_bytes(b"")
    (NEG / "corrupt.jpg").write_bytes(b"\xff\xd8\xff\xe0" + bytes(random.getrandbits(8) for _ in range(4000)))
    (NEG / "not-an-image.jpg").write_text("This is plain text saved with a .jpg name.\n")
    (NEG / "wrong-type.txt").write_text("Upload me to an image tool: it should be refused before processing.\n")
    real_png = io.BytesIO()
    logo(200).save(real_png, "PNG")
    (NEG / "png-named-as.jpg").write_bytes(real_png.getvalue())
    huge = Image.new("RGB", (9000, 9000), (37, 99, 235))
    huge.save(NEG / "very-large-9000px.png", optimize=True)


# --------------------------------------------------------------------------------------------- README

def write_readme() -> None:
    def table(cat: str) -> str:
        lines = ["| # | Tool (open /tools/…) | File(s) to upload | Options to try | What you should see |", "|---|---|---|---|---|"]
        for i, (slug, files, try_, expect) in enumerate(ROWS[cat], 1):
            lines.append(f"| {i} | `{slug}` | {files} | {try_} | {expect} |")
        return "\n".join(lines)

    readme = f"""# Image test files

Ready-made inputs for testing every **Image Tools** tool ({len(ROWS['image-tools'])}) and every **GIF & Animation** tool
({len(ROWS['gif-animation-tools'])}) by hand in the browser. All pictures are drawn by
`test-suite/lib/make_test_images.py`, so they are free to share. Rebuild the folder with:

```bash
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD":/w -w /w --entrypoint python shadowtools-worker:latest test-suite/lib/make_test_images.py
```

## How to test

1. Start the services (see `HOW_TO_TEST.md`) and open <http://localhost:4000>.
2. For each row below, open `http://localhost:4000/tools/<tool>`.
3. Drag the file(s) from the folder onto the upload box. Each file is named after its tool.
4. Click **Preview** on the uploaded file. It should open in the preview window.
5. Set the options from the table, then run the tool.
6. On the result, click **Preview** and compare it with *What you should see*. Then **Download** and open the file.
7. Mark the row ✅ or ❌, and write down what went wrong.

Most image tools run in your browser, so they work even with the backend off. `heic-to-jpg`, `heic-to-png` and
`animated-webp-maker` run on the server and need the backend and worker running.

## image-tools/ — Image Tools

{table('image-tools')}

## gif-animation-tools/ — GIF & Animation

{table('gif-animation-tools')}

## negative-tests/ — files that should be refused or handled cleanly

| File | Try it on | Expected |
|---|---|---|
| `empty.png` | any image tool | Refused with a clear message; no crash. |
| `corrupt.jpg` | resize-image, compress-image | A clear "could not read the image" error. |
| `not-an-image.jpg` | grayscale-image | A clear error, not a blank result. |
| `wrong-type.txt` | crop-image | Rejected at upload (wrong file type). |
| `png-named-as.jpg` | jpg-to-png, image-metadata-viewer | Either works (it is a real image) or explains the mismatch. |
| `very-large-9000px.png` | resize-image, compress-image | Works, or hits the size limit with a clear message; the page must not freeze. |
"""
    (OUT / "README.md").write_text(readme)


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    for d in (IMG, GIF, NEG):
        d.mkdir(parents=True)
    build_image_tools()
    build_gif_tools()
    build_negative()
    write_readme()
    n = sum(1 for p in OUT.rglob("*") if p.is_file())
    size = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print(f"wrote {n} files ({size / 1e6:.1f} MB) to {OUT}; heif={HEIF}")
    print("image tools:", len(ROWS["image-tools"]), "gif tools:", len(ROWS["gif-animation-tools"]))


if __name__ == "__main__":
    main()
