"""Real-input tests for the 60 Image Tools engines (generated sample images, no fixtures on disk)."""
from __future__ import annotations

import base64
import io
import json
import zipfile

import pytest
from PIL import Image, ImageDraw

from app.tools import REGISTRY, availability

IMAGE_SLUGS = [
    "jpg-to-png", "png-to-jpg", "webp-to-png", "png-to-webp", "webp-to-jpg", "jpg-to-webp", "bmp-to-png", "bmp-to-jpg",
    "tiff-to-png", "tiff-to-jpg", "gif-to-png", "gif-to-jpg", "heic-to-jpg", "heic-to-png", "svg-to-png", "svg-to-jpg",
    "ico-converter", "ico-to-png", "image-to-base64", "base64-to-image",
    "compress-image", "compress-jpg", "compress-png", "compress-webp", "optimize-image-for-web",
    "resize-image", "bulk-resize-images", "crop-image", "aspect-ratio-cropper", "rotate-image", "flip-image",
    "auto-orient-image", "straighten-image", "add-image-border", "pad-image-to-square", "trim-image-whitespace",
    "grayscale-image", "black-and-white-image", "invert-image-colors", "sepia-filter", "blur-image", "sharpen-image",
    "adjust-brightness-contrast", "adjust-saturation-hue", "gamma-correction", "pixelate-image", "vignette-filter", "duotone-filter",
    "watermark-image", "add-text-to-image", "blur-image-region", "strip-image-metadata", "image-metadata-viewer",
    "merge-images", "image-collage-maker", "split-image-grid", "round-image-corners", "change-image-dpi", "favicon-generator", "color-palette-extractor",
]


def _img(size=(240, 160), alpha=False) -> Image.Image:
    im = Image.new("RGBA" if alpha else "RGB", size, (255, 255, 255, 0) if alpha else (255, 255, 255))
    d = ImageDraw.Draw(im)
    d.rectangle((20, 20, size[0] - 40, size[1] - 40), fill=(200, 40, 40, 255) if alpha else (200, 40, 40))
    d.ellipse((size[0] // 2, size[1] // 3, size[0] - 10, size[1] - 10), fill=(30, 90, 200, 255) if alpha else (30, 90, 200))
    return im


def _bytes(fmt: str, alpha=False, **kw) -> bytes:
    im = _img(alpha=alpha and fmt in ("PNG", "WEBP", "GIF"))
    if fmt in ("JPEG", "BMP") and im.mode != "RGB":
        im = im.convert("RGB")
    buf = io.BytesIO()
    im.save(buf, fmt, **kw)
    return buf.getvalue()


SVG = b'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#c82828"/><circle cx="60" cy="40" r="25" fill="#1e5ac8"/></svg>'
JPG, PNG, WEBP = _bytes("JPEG"), _bytes("PNG", alpha=True), _bytes("WEBP")
BMP, TIFF, GIF = _bytes("BMP"), _bytes("TIFF"), _bytes("GIF")


def _heic() -> bytes | None:
    try:
        import pillow_heif  # noqa: F401
        buf = io.BytesIO()
        _img().save(buf, "HEIF")
        return buf.getvalue()
    except Exception:
        return None


def _ico() -> bytes:
    buf = io.BytesIO()
    _img((256, 256)).save(buf, "ICO", sizes=[(s, s) for s in (16, 32, 48, 64, 128, 256)])
    return buf.getvalue()


INPUT = {
    "jpg-to-png": ("a.jpg", JPG), "png-to-jpg": ("a.png", PNG), "webp-to-png": ("a.webp", WEBP), "png-to-webp": ("a.png", PNG),
    "webp-to-jpg": ("a.webp", WEBP), "jpg-to-webp": ("a.jpg", JPG), "bmp-to-png": ("a.bmp", BMP), "bmp-to-jpg": ("a.bmp", BMP),
    "tiff-to-png": ("a.tiff", TIFF), "tiff-to-jpg": ("a.tif", TIFF), "gif-to-png": ("a.gif", GIF), "gif-to-jpg": ("a.gif", GIF),
    "svg-to-png": ("a.svg", SVG), "svg-to-jpg": ("a.svg", SVG), "ico-to-png": ("a.ico", _ico()),
    "compress-jpg": ("a.jpg", JPG), "compress-png": ("a.png", PNG), "compress-webp": ("a.webp", WEBP),
}
OPTIONS = {
    "resize-image": {"width": 100}, "bulk-resize-images": {"width": 100}, "crop-image": {"x": 10, "y": 10, "width": 50, "height": 50},
    "aspect-ratio-cropper": {"ratio": "1:1"}, "rotate-image": {"angle": 90}, "straighten-image": {"angle": 5}, "add-image-border": {"width": 10},
    "watermark-image": {"text": "Shadow"}, "add-text-to-image": {"text": "Hello world"}, "blur-image-region": {}, "split-image-grid": {"columns": 2, "rows": 2},
    "change-image-dpi": {"dpi": 150}, "base64-to-image": {"data": "BASE64"},
}
MULTI = {"merge-images": 2, "image-collage-maker": 3}


def _inputs(slug: str):
    if slug in ("heic-to-jpg", "heic-to-png"):
        h = _heic()
        return None if h is None else [("a.heic", h)]
    if slug == "ico-converter":
        return [("a.png", PNG)]
    if slug == "base64-to-image":
        return []
    if slug in MULTI:
        return [(f"{i}.png", PNG) for i in range(MULTI[slug])]
    return [INPUT.get(slug, ("a.png", PNG))]


def _options(slug: str) -> dict:
    o = dict(OPTIONS.get(slug, {}))
    if slug == "base64-to-image":
        o["data"] = base64.b64encode(PNG).decode()
    return o


def _check_output(slug, r):
    assert r.status_code == 200, (slug, r.text[:300])
    ct = r.headers["content-type"]
    body = r.content
    assert body, slug
    if ct.startswith("image/") and "icon" not in ct:
        Image.open(io.BytesIO(body)).verify()
    elif ct == "application/zip":
        with zipfile.ZipFile(io.BytesIO(body)) as z:
            assert z.namelist() and z.testzip() is None
            for n in z.namelist():
                assert "/" not in n and ".." not in n
                if n.lower().endswith((".png", ".jpg", ".webp")):
                    Image.open(io.BytesIO(z.read(n))).verify()
    elif ct.startswith("application/json"):
        json.loads(body)


def test_registry_has_all_60_and_no_collisions():
    assert len(IMAGE_SLUGS) == len(set(IMAGE_SLUGS)) == 60
    assert all(s in REGISTRY for s in IMAGE_SLUGS)
    assert len(REGISTRY) == 61 + 60 + 68 + 30 + 28 + 34 + 24 + 22 + 28 + 20 + 10 + 28 + 26 + 22 + 22 + 473   # + 473 tools in categories 15-38 (ffmpeg, GIF, SEO, ...); PDF + Image + Developer + Text + File & Archive tools
    assert availability()["svg-to-png"] and availability()["heic-to-jpg"]


@pytest.mark.parametrize("slug", IMAGE_SLUGS)
def test_every_image_tool_works(call, slug):
    files = _inputs(slug)
    if files is None:
        pytest.skip("pillow-heif cannot encode a HEIC sample here")
    r = call(slug, files, _options(slug))
    _check_output(slug, r)


def test_convert_magic(call):
    assert call("jpg-to-png", [("a.jpg", JPG)]).content[:4] == b"\x89PNG"
    assert call("png-to-jpg", [("a.png", PNG)]).content[:2] == b"\xff\xd8"
    assert call("png-to-webp", [("a.png", PNG)]).content[:4] == b"RIFF"
    assert call("ico-converter", [("a.png", PNG)]).content[:4] == b"\x00\x00\x01\x00"


def test_png_transparency_becomes_background_in_jpg(call):
    out = Image.open(io.BytesIO(call("png-to-jpg", [("a.png", PNG)], {"background": "#00ff00"}).content))
    assert out.mode == "RGB" and out.getpixel((2, 2))[1] > 200


def test_resize_exact_and_percent(call):
    out = Image.open(io.BytesIO(call("resize-image", [("a.jpg", JPG)], {"width": 120, "height": 120, "keep_aspect": False}).content))
    assert out.size == (120, 120)
    out = Image.open(io.BytesIO(call("resize-image", [("a.jpg", JPG)], {"mode": "percent", "percent": 50}).content))
    assert out.size == (120, 80)


def test_crop_outside_rejected(call):
    r = call("crop-image", [("a.jpg", JPG)], {"unit": "pixels", "x": 500, "y": 0, "width": 10, "height": 10})
    assert r.status_code == 400


def test_compress_target_kb_and_smaller(call):
    big = io.BytesIO()
    import numpy as np
    Image.fromarray(np.random.RandomState(1).randint(0, 255, (600, 800, 3), dtype="uint8")).save(big, "JPEG", quality=98)
    out = call("compress-jpg", [("n.jpg", big.getvalue())], {"target_kb": 100}).content
    assert len(out) <= 100 * 1024 < len(big.getvalue())


def test_base64_roundtrip(call):
    txt = call("image-to-base64", [("a.png", PNG)], {"style": "data_uri"}).content.decode()
    assert txt.startswith("data:image/png;base64,")
    r = call("base64-to-image", [], {"data": txt})
    assert r.status_code == 200 and r.content[:4] == b"\x89PNG"


def test_base64_garbage_rejected(call):
    assert call("base64-to-image", [], {"data": "not an image!!"}).status_code in (400, 422)


def test_trim_whitespace_shrinks(call):
    im = Image.new("RGB", (200, 200), "white")
    ImageDraw.Draw(im).rectangle((80, 80, 120, 120), fill="black")
    buf = io.BytesIO(); im.save(buf, "PNG")
    out = Image.open(io.BytesIO(call("trim-image-whitespace", [("a.png", buf.getvalue())]).content))
    assert out.size[0] < 60 and out.size[1] < 60


def test_pad_to_square(call):
    out = Image.open(io.BytesIO(call("pad-image-to-square", [("a.jpg", JPG)]).content))
    assert out.size[0] == out.size[1] == 240


def test_grayscale_is_gray(call):
    out = Image.open(io.BytesIO(call("grayscale-image", [("a.jpg", JPG)]).content)).convert("RGB")
    r, g, b = out.getpixel((60, 60))
    assert abs(r - g) < 6 and abs(g - b) < 6


def test_filters_keep_alpha(call):
    out = Image.open(io.BytesIO(call("sepia-filter", [("a.png", PNG)]).content))
    assert out.mode == "RGBA" and out.getchannel("A").getpixel((0, 0)) == 0


def test_split_grid_count(call):
    z = zipfile.ZipFile(io.BytesIO(call("split-image-grid", [("a.jpg", JPG)], {"columns": 3, "rows": 2}).content))
    assert len(z.namelist()) == 6


def test_favicon_pack(call):
    z = zipfile.ZipFile(io.BytesIO(call("favicon-generator", [("a.png", PNG)]).content))
    assert {"favicon.ico", "apple-touch-icon.png", "site.webmanifest"} <= set(z.namelist())


def test_dpi_written(call):
    out = Image.open(io.BytesIO(call("change-image-dpi", [("a.jpg", JPG)], {"dpi": 200}).content))
    assert round(out.info["dpi"][0]) == 200


def test_strip_metadata_removes_exif(call):
    im = _img()
    exif = Image.Exif(); exif[271] = "SecretCam"
    buf = io.BytesIO(); im.save(buf, "JPEG", exif=exif)
    assert b"SecretCam" in buf.getvalue()
    assert b"SecretCam" not in call("strip-image-metadata", [("a.jpg", buf.getvalue())]).content


def test_metadata_viewer_reports(call):
    exif = Image.Exif(); exif[271] = "SecretCam"
    buf = io.BytesIO(); _img().save(buf, "JPEG", exif=exif)
    rep = json.loads(call("image-metadata-viewer", [("a.jpg", buf.getvalue())]).content)
    assert rep["width"] == 240 and rep["exif"]["Make"] == "SecretCam"


def test_palette_json(call):
    rep = json.loads(call("color-palette-extractor", [("a.png", PNG)], {"colors": 4}).content)
    assert 1 <= len(rep["colors"]) <= 4 and rep["colors"][0]["hex"].startswith("#")


def test_exif_orientation_applied(call):
    exif = Image.Exif(); exif[274] = 6
    buf = io.BytesIO(); _img((200, 100)).save(buf, "JPEG", exif=exif)
    out = Image.open(io.BytesIO(call("auto-orient-image", [("a.jpg", buf.getvalue())]).content))
    assert out.size == (100, 200)


def test_svg_with_entities_rejected(call):
    evil = b'<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x "boom">]><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><text>&x;</text></svg>'
    assert call("svg-to-png", [("e.svg", evil)]).status_code in (400, 415, 422)


def test_decompression_bomb_rejected(call):
    big = io.BytesIO(); Image.new("1", (30000, 30000), 1).save(big, "PNG")
    r = call("compress-image", [("b.png", big.getvalue())])
    assert r.status_code in (400, 413, 422)


@pytest.mark.parametrize("slug", [s for s in IMAGE_SLUGS if s not in ("base64-to-image", "heic-to-jpg", "heic-to-png")])
def test_corrupt_file_rejected(call, slug):
    name = _inputs(slug)[0][0]
    r = call(slug, [(name, b"this is not an image at all" * 20)], _options(slug))
    assert r.status_code in (400, 415, 422), (slug, r.status_code)


def test_pdf_disguised_as_image_rejected(call):
    assert call("compress-image", [("x.png", b"%PDF-1.4\n" + b"0" * 200)]).status_code in (400, 415, 422)


def test_output_names_are_safe(call):
    r = call("jpg-to-png", [("../../etc/pass wd<>.jpg", JPG)])
    cd = r.headers.get("content-disposition", "")
    assert ".." not in cd and "/" not in cd.split("filename", 1)[-1]


# ---------------------------------------------------------------- catalog <-> worker consistency
from pathlib import Path  # noqa: E402

CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend/src/main/resources/catalog/image-tools.json"
needs_catalog = pytest.mark.skipif(not CATALOG.exists(), reason="backend catalog not in this checkout")


def _catalog():
    return json.loads(CATALOG.read_text(encoding="utf-8"))


def _sample_for(entry):
    slug = entry["slug"]
    files = entry["definition"]["files"]
    if files is None:
        return []
    n = max(files["min"], 1)
    ext = files["accept"][0]
    if slug.startswith("heic"):
        h = _heic()
        return None if h is None else [("a.heic", h)]
    if ext == ".svg":
        return [("a.svg", SVG)]
    if ext == ".ico":
        return [("a.ico", _ico())]
    fmt = {".jpg": ("JPEG", JPG), ".png": ("PNG", PNG), ".webp": ("WEBP", WEBP), ".bmp": ("BMP", BMP), ".tif": ("TIFF", TIFF), ".gif": ("GIF", GIF)}[ext]
    return [(f"{i}{ext}", fmt[1]) for i in range(n)]


def _defaults(entry):
    o = {}
    for f in entry["definition"]["options"]:
        if "default" in f:
            o[f["name"]] = f["default"]
        elif f.get("required"):
            o[f["name"]] = base64.b64encode(PNG).decode() if f["name"] == "data" else "Sample text"
    return o


@needs_catalog
def test_catalog_has_exactly_the_60_slugs_and_valid_definitions():
    cat = _catalog()
    assert [e["slug"] for e in cat] and sorted(e["slug"] for e in cat) == sorted(IMAGE_SLUGS)
    codes = [e["code"] for e in cat]
    assert len(set(codes)) == 60
    for e in cat:
        expected_strategy = "SERVER_PYTHON" if e["slug"] in ("heic-to-jpg", "heic-to-png") else "CLIENT_SIDE"
        assert e["status"] == "READY" and e["categoryCode"] == "cat_image" and e["strategy"] == expected_strategy
        assert e["name"] and e["khName"] and e["shortDescription"] and e["khShortDesc"], e["slug"]
        d = e["definition"]
        assert d["output"]
        for f in d["options"]:
            assert f["type"] in ("select", "number", "text", "textarea", "boolean", "color"), (e["slug"], f)
            if f["type"] == "select":
                assert any(o["value"] == f["default"] for o in f["options"]), (e["slug"], f["name"])
        if d["files"] is not None:
            assert d["files"]["accept"] and 1 <= d["files"]["min"] <= d["files"]["max"] <= 50
        else:
            assert e["slug"] in ("base64-to-image",)


@needs_catalog
@pytest.mark.parametrize("slug", IMAGE_SLUGS)
def test_catalog_defaults_run_on_the_worker(call, slug):
    entry = next(e for e in _catalog() if e["slug"] == slug)
    files = _sample_for(entry)
    if files is None:
        pytest.skip("no HEIC encoder")
    r = call(slug, files, _defaults(entry))
    _check_output(slug, r)


@needs_catalog
@pytest.mark.parametrize("slug", IMAGE_SLUGS)
def test_every_select_choice_is_accepted_by_the_worker(call, slug):
    entry = next(e for e in _catalog() if e["slug"] == slug)
    files = _sample_for(entry)
    if files is None:
        pytest.skip("no HEIC encoder")
    for f in entry["definition"]["options"]:
        if f["type"] != "select":
            continue
        for choice in f["options"]:
            opts = _defaults(entry)
            opts[f["name"]] = choice["value"]
            r = call(slug, files, opts)
            assert r.status_code == 200, (slug, f["name"], choice["value"], r.text[:200])


@needs_catalog
def test_catalog_accept_lists_reject_wrong_types(call):
    for e in _catalog():
        files = e["definition"]["files"]
        if files is None or e["slug"].startswith("heic"):
            continue
        wrong = ("a.pdf", b"%PDF-1.4\n" + b"0" * 100)
        assert call(e["slug"], [wrong], _defaults(e)).status_code in (400, 415, 422), e["slug"]
