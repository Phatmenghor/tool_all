"""Category 19: Social Media Tools (cat_social). 14 tools on Pillow and the standard library; no network access."""
from __future__ import annotations

import html as htmllib
import io
import math
import re
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from PIL import Image, ImageDraw, ImageOps

from . import file_common as fc
from . import xkit
from .gif_common import IMG_KINDS, font, hex_rgba, text_size, zip_bytes
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "social"
xkit.group_limits(CAT, {
    "image": "Pictures must be PNG, JPG, WebP or GIF (checked by content, not only by name), up to 16 million pixels. Results are made on our server and deleted shortly after.",
    "text": "Text boxes are limited. Platform limits change from time to time, so treat the numbers as a guide and check the app before you post.",
    "calc": "Numbers are limited to sensible ranges. Results are estimates from the numbers you give; platforms may count things differently.",
})
IMG = xkit.files_spec("Picture", [".png", ".jpg", ".jpeg", ".webp", ".gif"], 1, 1, IMG_KINDS)
PRESETS = {"ig-square": (1080, 1080, "Instagram square"), "ig-portrait": (1080, 1350, "Instagram portrait 4:5"), "ig-landscape": (1080, 566, "Instagram landscape"), "story-reel": (1080, 1920, "Story / Reel / TikTok 9:16"),
           "youtube-thumb": (1280, 720, "YouTube thumbnail"), "x-post": (1600, 900, "X post image 16:9"), "linkedin-post": (1200, 627, "LinkedIn post"), "fb-post": (1200, 630, "Facebook link post"), "fb-cover": (820, 312, "Facebook cover")}
OUT = [("png", "PNG"), ("jpg", "JPG (smaller)")]


def _open(files_in):
    im = xkit.open_img(files_in[0][1])
    if getattr(im, "n_frames", 1) > 1:
        im.seek(0)
    return ImageOps.exif_transpose(im.convert("RGBA"))


def _encode(im: Image.Image, fmt: str, bg=(255, 255, 255)) -> tuple[bytes, str, str]:
    b = io.BytesIO()
    if fmt == "jpg":
        flat = Image.new("RGB", im.size, bg)
        flat.paste(im, mask=im.getchannel("A") if im.mode == "RGBA" else None)
        flat.save(b, "JPEG", quality=92, optimize=True)
        return b.getvalue(), "jpg", "image/jpeg"
    im.save(b, "PNG", optimize=True)
    return b.getvalue(), "png", "image/png"


def _fit(im, w, h, mode, focus="center", bg=(255, 255, 255, 255)):
    fx = {"left": 0.0, "right": 1.0, "top": 0.5, "bottom": 0.5, "center": 0.5}[focus]
    fy = {"top": 0.0, "bottom": 1.0, "left": 0.5, "right": 0.5, "center": 0.5}[focus]
    if mode == "crop":
        return ImageOps.fit(im, (w, h), Image.LANCZOS, centering=(fx, fy))
    r = min(w / im.width, h / im.height)
    nw, nh = max(1, round(im.width * r)), max(1, round(im.height * r))
    out = Image.new("RGBA", (w, h), bg)
    out.alpha_composite(im.resize((nw, nh), Image.LANCZOS), ((w - nw) // 2, (h - nh) // 2))
    return out


# ------------------------------------------------------------------ 1
@tool(CAT, "social-post-image-resizer", "image", "Social Post Image Resizer", "ឧបករណ៍កែទំហំរូបភាពបណ្តាញសង្គម",
      "Crop or pad a picture to the exact size for Instagram, Story or Reel, YouTube, X, LinkedIn and Facebook.",
      "កាត់ ឬបន្ថែមគែមរូបភាពឱ្យត្រូវទំហំពិតប្រាកដសម្រាប់ Instagram Story ឬ Reel YouTube X LinkedIn និង Facebook។",
      [sel("preset", "Where will you post it?", "ig-square", [(k, f"{v[2]} ({v[0]} x {v[1]})") for k, v in PRESETS.items()]), sel("fit", "How to fit", "crop", [("crop", "Crop to fill"), ("pad", "Keep everything and add borders")]),
       sel("focus", "Keep this part when cropping", "center", [("center", "Centre"), ("top", "Top"), ("bottom", "Bottom"), ("left", "Left"), ("right", "Right")]), text("background", "Border colour", "#FFFFFF", "#FFFFFF", "#FFFFFF"),
       sel("format", "Result", "png", OUT)], IMG, "png|jpg")
def social_post_image_resizer(p, files_in, limits):
    im = _open(files_in)
    w, h, label = PRESETS[p["preset"]]
    bg = hex_rgba(p["background"], (255, 255, 255, 255))
    out = _fit(im, w, h, p["fit"], p["focus"], bg)
    data, ext, mime = _encode(out, p["format"], bg[:3])
    return binary(p, data, f"{xkit.stem_of(files_in, 'picture')}-{p['preset']}.{ext}", mime, limits, {"preset": label, "width": w, "height": h, "from": f"{im.width}x{im.height}", "fit": p["fit"]})


# ------------------------------------------------------------------ 2
@tool(CAT, "social-carousel-image-splitter", "image", "Carousel Image Splitter", "ឧបករណ៍បំបែករូបភាព Carousel",
      "Cut a wide panorama into 2 to 10 seamless carousel slides for Instagram or LinkedIn and download them as a ZIP.",
      "កាត់រូបភាពទូលាយជាស្លាយ Carousel ២ ដល់ ១០ ដែលតភ្ជាប់គ្នាល្អសម្រាប់ Instagram ឬ LinkedIn ហើយទាញយកជា ZIP។",
      [num("slides", "Number of slides", 3, 2, 10), sel("ratio", "Slide shape", "square", [("square", "Square 1080 x 1080"), ("portrait", "Portrait 1080 x 1350")]), sel("format", "Pictures", "jpg", OUT), sel("focus", "Keep this part when cropping", "center", [("center", "Centre"), ("top", "Top"), ("bottom", "Bottom")])],
      IMG, "zip")
def social_carousel_image_splitter(p, files_in, limits):
    im = _open(files_in)
    n, sw, sh = p["slides"], 1080, 1080 if p["ratio"] == "square" else 1350
    full = _fit(im, n * sw, sh, "crop", p["focus"])
    members = []
    for i in range(n):
        data, ext, _ = _encode(full.crop((i * sw, 0, (i + 1) * sw, sh)), p["format"])
        members.append((f"slide-{i + 1:02d}.{ext}", data))
    return binary(p, zip_bytes(members), f"{xkit.stem_of(files_in, 'carousel')}-carousel.zip", "application/zip", limits, {"slides": n, "slideSize": f"{sw}x{sh}", "totalWidth": n * sw})


# ------------------------------------------------------------------ 3
@tool(CAT, "instagram-grid-splitter", "image", "Instagram Grid Splitter", "ឧបករណ៍បំបែក Grid Instagram",
      "Split one picture into a 3 x 1, 3 x 2, 3 x 3 or 3 x 4 grid of tiles, numbered in the order to post them.",
      "បំបែករូបភាពមួយជា grid ៣ x ១ ៣ x ២ ៣ x ៣ ឬ ៣ x ៤ ដែលដាក់លេខតាមលំដាប់ត្រូវបង្ហោះ។",
      [sel("grid", "Grid", "3x3", [("3x1", "3 x 1"), ("3x2", "3 x 2"), ("3x3", "3 x 3"), ("3x4", "3 x 4")]), sel("tile", "Tile shape", "portrait", [("portrait", "Portrait 4:5 (current Instagram grid)"), ("square", "Square")]),
       sel("format", "Pictures", "jpg", OUT)], IMG, "zip")
def instagram_grid_splitter(p, files_in, limits):
    im = _open(files_in)
    cols, rows = 3, int(p["grid"][2])
    tw, th = (360, 450) if p["tile"] == "portrait" else (360, 360)
    full = _fit(im, cols * tw, rows * th, "crop")
    members = []
    for r in range(rows):
        for c in range(cols):
            data, ext, _ = _encode(full.crop((c * tw, r * th, (c + 1) * tw, (r + 1) * th)), p["format"])
            order = (rows - 1 - r) * cols + (cols - c)
            members.append((f"post-{order:02d}-row{r + 1}-col{c + 1}.{ext}", data))
    members.sort(key=lambda m: m[0])
    return binary(p, zip_bytes(members), f"{xkit.stem_of(files_in, 'grid')}-grid.zip", "application/zip", limits, {"tiles": len(members), "tileSize": f"{tw}x{th}", "postingOrder": "post in the order of the file numbers 01, 02, 03 ..."})


# ------------------------------------------------------------------ 4
@tool(CAT, "youtube-thumbnail-safe-zone-previewer", "image", "YouTube Thumbnail Safe Zone Previewer", "ឧបករណ៍មើលតំបន់សុវត្ថិភាព Thumbnail YouTube",
      "Overlay the timestamp area and the safe zone on a thumbnail so you can see what a phone or the video list would hide.",
      "ដាក់ការណែនាំតំបន់ពេលវេលា និងតំបន់សុវត្ថិភាពលើ thumbnail ដើម្បីមើលអ្វីដែលទូរស័ព្ទ ឬបញ្ជីវីដេអូនឹងបាំង។",
      [boolean("timestamp", "Show the timestamp area", True), boolean("safe", "Show the safe zone", True), boolean("mobile", "Show the narrow mobile crop (4:3 centre)", True), sel("format", "Result", "png", OUT)], IMG, "png|jpg")
def youtube_thumbnail_safe_zone_previewer(p, files_in, limits):
    im = _open(files_in)
    base = _fit(im, 1280, 720, "crop")
    ov = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    f = font(22)
    if p["timestamp"]:
        d.rectangle((1280 - 190, 720 - 70, 1280, 720), fill=(220, 38, 38, 140))
        d.text((1280 - 180, 720 - 52), "timestamp", font=f, fill=(255, 255, 255, 255))
    if p["safe"]:
        d.rectangle((64, 36, 1280 - 64, 720 - 36), outline=(16, 185, 129, 255), width=4)
        d.text((74, 44), "safe zone", font=f, fill=(16, 185, 129, 255))
    if p["mobile"]:
        x0 = (1280 - 960) // 2
        d.rectangle((0, 0, x0, 720), fill=(0, 0, 0, 110))
        d.rectangle((1280 - x0, 0, 1280, 720), fill=(0, 0, 0, 110))
        d.text((x0 + 10, 680), "4:3 mobile crop", font=f, fill=(255, 255, 255, 255))
    base.alpha_composite(ov)
    data, ext, mime = _encode(base, p["format"])
    notes = ["Keep faces and text inside the green safe zone.", "The timestamp badge covers the bottom right corner."]
    return binary(p, data, f"{xkit.stem_of(files_in, 'thumbnail')}-safe-zone.{ext}", mime, limits, {"size": "1280x720", "fileBytes": len(data), "under2MB": "yes" if len(data) < 2 * 1024 * 1024 else "no", "tip": notes[0]})


# ------------------------------------------------------------------ 5
LIMITS = {"instagram": (2200, 150, 125), "tiktok": (4000, 80, 100), "x": (280, 160, 280), "linkedin": (3000, 220, 210), "facebook": (63206, 101, 477), "youtube": (5000, 1000, 100)}
BLANK = "⠀"


@tool(CAT, "social-bio-caption-formatter", "text", "Bio & Caption Formatter", "ឧបករណ៍រៀបចំ Bio និង Caption",
      "Clean spacing, keep blank lines on Instagram and TikTok with an invisible spacer, and add bullets or dividers to a caption or bio.",
      "សម្អាតចន្លោះ រក្សាបន្ទាត់ទទេលើ Instagram និង TikTok ដោយអក្សរមើលមិនឃើញ និងបន្ថែមចំណុច ឬបន្ទាត់ខណ្ឌលើ caption ឬ bio។",
      [area("text", "Your text", "Hello   world!!   \n\n\n\nNew post today\n- tip one\n- tip two\n\n\nLink in bio"), sel("platform", "Platform", "instagram", [(k, k.capitalize() if k != "x" else "X") for k in LIMITS]), sel("kind", "It is a", "caption", [("caption", "Caption or post"), ("bio", "Profile bio")]),
       sel("bullet", "Bullet style", "keep", [("keep", "Keep mine"), ("dot", "Dot •"), ("dash", "Dash –"), ("arrow", "Arrow ➜"), ("check", "Check ✓"), ("none", "No bullets")]), sel("divider", "Divider between paragraphs", "none", [("none", "None"), ("line", "—————"), ("dots", "• • •"), ("stars", "✦ ✦ ✦")]),
       boolean("keep_breaks", "Keep blank lines (invisible spacer)", True)])
def social_bio_caption_formatter(p, files_in, limits):
    raw = p["text"].replace("\r", "")
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in raw.split("\n")]
    mark = {"dot": "•", "dash": "–", "arrow": "➜", "check": "✓"}
    out = []
    for ln in lines:
        m = re.match(r"^([-*•–➜✓]|\d+[.)])\s+(.*)$", ln)
        if m and p["bullet"] != "keep":
            ln = (mark[p["bullet"]] + " " + m.group(2)) if p["bullet"] != "none" else m.group(2)
        out.append(ln)
    paras, cur = [], []
    for ln in out:
        if ln:
            cur.append(ln)
        elif cur:
            paras.append(cur)
            cur = []
    if cur:
        paras.append(cur)
    if not paras:
        raise err("EMPTY_INPUT", "Please type some text.")
    sep = {"none": "", "line": "—————", "dots": "• • •", "stars": "✦ ✦ ✦"}[p["divider"]]
    spacer = BLANK if p["keep_breaks"] and p["platform"] in ("instagram", "tiktok") else ""
    pieces = []
    for i, para in enumerate(paras):
        if i:
            pieces.append(spacer)
            if sep:
                pieces += [sep, spacer]
        pieces += para
    res = "\n".join(pieces)
    cap, bio, fold = LIMITS[p["platform"]]
    lim = bio if p["kind"] == "bio" else cap
    return rep(p, {"answer": f"{len(res)} of {lim} characters", "characters": len(res), "limit": lim, "fits": "yes" if len(res) <= lim else "no", "paragraphs": len(paras), "spacerLines": sum(1 for x in pieces if x == BLANK), "formattedText": res}, limits)


# ------------------------------------------------------------------ 6
def _x_weight(s: str) -> int:
    s = re.sub(r"https?://\S+", "x" * 23, s)
    return sum(2 if (0x1100 <= ord(c) <= 0x11FF or 0x2E80 <= ord(c) <= 0xD7FF or 0xF900 <= ord(c) <= 0xFAFF or 0xFF00 <= ord(c) <= 0xFFEF or ord(c) >= 0x1F000) else 1 for c in s)


@tool(CAT, "social-character-truncation-checker", "text", "Character Limit & Fold Checker", "ឧបករណ៍ពិនិត្យដែនកំណត់តួអក្សរ និង Fold",
      "Check one text against X, Instagram, TikTok, LinkedIn, YouTube and Facebook limits and see where the See more fold cuts it.",
      "ពិនិត្យអក្សរមួយប្រឆាំងនឹងដែនកំណត់ X Instagram TikTok LinkedIn YouTube និង Facebook ហើយមើលកន្លែងដែល See more កាត់។",
      [area("text", "Your post", "Big news: our new tools are live! Convert, compress and edit your files in seconds, free and private. Try them now at https://example.com/tools and tell us what you think. #launch #tools")])
def social_character_truncation_checker(p, files_in, limits):
    t = p["text"].strip()
    if not t:
        raise err("EMPTY_INPUT", "Please type or paste your post.")
    rows = []
    for name, (cap, bio, fold) in LIMITS.items():
        n = _x_weight(t) if name == "x" else len(t)
        rows.append({"platform": name.capitalize() if name != "x" else "X", "limit": cap, "length": n, "fits": "yes" if n <= cap else f"over by {n - cap}",
                     "fold at": "no fold" if name == "x" else fold, "shown before See more": ("(all of it)" if name == "x" or len(t) <= fold else (t[:fold].rsplit(" ", 1)[0] + " ..."))[:140]})
    return rep(p, {"answer": f"{len(t)} characters ({sum(1 for r in rows if r['fits'] == 'yes')} of 6 platforms fit)", "characters": len(t), "words": len(t.split()), "xWeightedLength": _x_weight(t), "platforms": rows}, limits)


# ------------------------------------------------------------------ 7
@tool(CAT, "hashtag-cleaner-grouper", "text", "Hashtag Cleaner & Grouper", "ឧបករណ៍សម្អាត និងដាក់ក្រុម Hashtag",
      "Remove duplicates, fix capitals, strip bad characters and spam tags, and split your hashtags into sets of the size you want.",
      "លុបស្ទួន កែអក្សរធំ លុបតួអក្សរមិនល្អ និងស្លាកសារឥតបានការ ហើយបំបែក hashtag ជាសំណុំតាមទំហំដែលអ្នកចង់បាន។",
      [area("text", "Hashtags (any separators)", "#travel #Travel #phnom penh, #street_food #food-lover #follow4follow #2026 #AngkorWat #angkorwat #sunset!!"), num("per_set", "Tags per set", 30, 1, 60), sel("case", "Letter style", "camel", [("camel", "CamelCase (#StreetFood)"), ("lower", "all lowercase"), ("keep", "Keep as typed")]),
       area("banned", "Tags to remove (one per line)", "follow4follow\nlikeforlike\nf4f", required=False), boolean("drop_numbers", "Remove tags that are only numbers", True)])
def hashtag_cleaner_grouper(p, files_in, limits):
    banned = {re.sub(r"\W", "", b.lower()) for b in lines_of(p["banned"], cap=500)}
    raw = [t for t in re.split(r"(?=#)", p["text"].replace(",", " ").replace(";", " ").replace("\n", " ")) if t.strip()]
    out, seen, dropped = [], set(), []
    for chunk in raw:
        words = [w for w in re.split(r"[\s_-]+", chunk.strip().lstrip("#")) if w] if chunk.strip().startswith("#") else [chunk.strip()]
        if p["case"] == "camel":
            body = "".join(w if (len(words) == 1 and w.islower()) else w[:1].upper() + w[1:] for w in words)
        elif p["case"] == "lower":
            body = "".join(words).lower()
        else:
            body = "".join(words)
        body = re.sub(r"[\W_]", "", body, flags=re.UNICODE)
        if not body or len(body) > 100:
            dropped.append(chunk.strip()[:30])
            continue
        if p["drop_numbers"] and body.isdigit():
            dropped.append("#" + body)
            continue
        key = body.lower()
        if key in banned:
            dropped.append("#" + body)
            continue
        if key in seen:
            continue
        seen.add(key)
        out.append("#" + body)
    if not out:
        raise err("NO_HASHTAGS", "No usable hashtags were found.")
    n = p["per_set"]
    sets = [out[i:i + n] for i in range(0, len(out), n)]
    data = {"answer": f"{len(out)} clean hashtags in {len(sets)} set(s)", "kept": len(out), "removed": len(dropped), "sets": len(sets), "cleanHashtags": " ".join(out)}
    data["setList"] = [{"set": i + 1, "tags": len(s), "hashtags": " ".join(s)} for i, s in enumerate(sets)]
    if dropped:
        data["removedList"] = [{"removed": d} for d in dropped[:50]]
    return rep(p, data, limits)


# ------------------------------------------------------------------ 8
def _plen(s: str, site: str) -> int:
    return _x_weight(s) if site == "x" else len(s)


@tool(CAT, "social-thread-splitter", "text", "Thread Splitter", "ឧបករណ៍បំបែក Thread",
      "Split a long text into numbered posts for X, Threads, Bluesky or Mastodon, breaking at paragraphs and sentences and keeping links whole.",
      "បំបែកអក្សរវែងជាការបង្ហោះមានលេខសម្រាប់ X Threads Bluesky ឬ Mastodon ដោយកាត់តាមកថាខណ្ឌ និងប្រយោគ ហើយរក្សាតំណឱ្យពេញ។",
      [area("text", "Long text", "Here is why small tools matter. They do one job and do it well.\n\nFirst, they are fast. You open the page, drop your file and get the answer in seconds without creating an account. That saves a surprising amount of time over a week.\n\nSecond, they respect your privacy. Files are processed and deleted. Read more at https://example.com/privacy and decide for yourself."),
       sel("site", "Where", "x", [("x", "X (280)"), ("threads", "Threads (500)"), ("bluesky", "Bluesky (300)"), ("mastodon", "Mastodon (500)")]), sel("numbering", "Numbering", "slash", [("slash", "1/5 at the end"), ("paren", "(1/5) at the start"), ("none", "None")])])
def social_thread_splitter(p, files_in, limits):
    lim = {"x": 280, "threads": 500, "bluesky": 300, "mastodon": 500}[p["site"]]
    src = p["text"].strip()
    if not src:
        raise err("EMPTY_INPUT", "Please paste the text.")
    reserve = 0 if p["numbering"] == "none" else 8
    room = lim - reserve
    units = []
    for para in re.split(r"\n\s*\n", src):
        sents = re.split(r"(?<=[.!?])\s+", " ".join(para.split()))
        units.append(sents)
    pieces, cur = [], ""

    def flush():
        nonlocal cur
        if cur.strip():
            pieces.append(cur.strip())
        cur = ""

    def add(seg, joiner):
        nonlocal cur
        cand = (cur + joiner + seg) if cur else seg
        if _plen(cand, p["site"]) <= room:
            cur = cand
            return
        flush()
        if _plen(seg, p["site"]) <= room:
            cur = seg
            return
        words = seg.split(" ")
        for w in words:
            if _plen(w, p["site"]) > room and not re.match(r"https?://", w):
                for i in range(0, len(w), room - 1):
                    flush()
                    cur = w[i:i + room - 1]
                continue
            cand = (cur + " " + w) if cur else w
            if _plen(cand, p["site"]) <= room:
                cur = cand
            else:
                flush()
                cur = w
    for para in units:
        for j, s in enumerate(para):
            add(s, " " if j else "\n\n")
        if cur:
            cur += ""
    flush()
    n = len(pieces)
    posts = []
    for i, t in enumerate(pieces, 1):
        full = t if p["numbering"] == "none" else (f"{t} {i}/{n}" if p["numbering"] == "slash" else f"({i}/{n}) {t}")
        if _plen(full, p["site"]) > lim:
            raise err("POST_TOO_LONG", "A post is still over the limit because of one very long word or link. Shorten it.")
        posts.append(full)
    return rep(p, {"answer": f"{n} post(s) for {p['site']}", "posts": n, "limit": lim, "longestPost": max(_plen(x, p["site"]) for x in posts), "thread": [{"post": i + 1, "length": _plen(t, p["site"]), "text": t} for i, t in enumerate(posts)], "allPosts": "\n\n---\n\n".join(posts)}, limits)


# ------------------------------------------------------------------ 9
def _ts(sec: int) -> str:
    h, r = divmod(sec, 3600)
    m, s = divmod(r, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}" if False else (f"{m:02d}:{s:02d}")


def _parse_ts(s: str):
    parts = s.split(":")
    if not 2 <= len(parts) <= 3 or not all(x.isdigit() for x in parts):
        return None
    v = [int(x) for x in parts]
    if any(x > 59 for x in v[1:]):
        return None
    return v[0] * 60 + v[1] if len(v) == 2 else v[0] * 3600 + v[1] * 60 + v[2]


@tool(CAT, "youtube-chapter-timestamp-formatter", "text", "YouTube Chapter Formatter", "ឧបករណ៍រៀបចំ Chapter YouTube",
      "Validate and tidy YouTube chapter timestamps, sort them, and check the rules: start at 0:00, at least 3 chapters, 10 seconds apart.",
      "ផ្ទៀងផ្ទាត់ និងរៀបចំ timestamp chapter YouTube តម្រៀប ហើយពិនិត្យច្បាប់៖ ចាប់ផ្តើមនៅ 0:00 យ៉ាងតិច ៣ chapter និងឃ្លាតគ្នា ១០ វិនាទី។",
      [area("text", "Chapters (time then title, one per line)", "0:00 Intro\n1:05 - Setting up\n3:30 Main demo\n10:2 Wrap up\n12:45 Outro"), text("video_length", "Video length (optional, mm:ss or h:mm:ss)", "", "15:00", "")])
def youtube_chapter_timestamp_formatter(p, files_in, limits):
    items, issues = [], []
    for i, ln in enumerate(lines_of(p["text"], cap=200), 1):
        m = re.match(r"^\W*(\d{1,2}(?::\d{1,2}){1,2})\s*[-–—:|.)]*\s*(.*)$", ln)
        if not m:
            issues.append({"line": i, "level": "error", "message": f"'{ln[:40]}' does not start with a time like 1:05."})
            continue
        t = _parse_ts(m.group(1))
        if t is None:
            issues.append({"line": i, "level": "error", "message": f"'{m.group(1)}' is not a valid time (minutes and seconds go up to 59)."})
            continue
        title = m.group(2).strip()
        if not title:
            issues.append({"line": i, "level": "error", "message": f"The chapter at {m.group(1)} has no title."})
            continue
        items.append((t, title))
    if not items:
        raise err("NO_CHAPTERS", "No valid chapters were found. Use lines like: 0:00 Intro")
    items.sort()
    if items[0][0] != 0:
        issues.append({"line": 0, "level": "error", "message": "The first chapter must start at 0:00."})
    if len(items) < 3:
        issues.append({"line": 0, "level": "error", "message": f"YouTube needs at least 3 chapters (you have {len(items)})."})
    for a, b in zip(items, items[1:]):
        if b[0] - a[0] < 10:
            issues.append({"line": 0, "level": "error", "message": f"'{a[1]}' and '{b[1]}' are only {b[0] - a[0]} seconds apart. Chapters must be at least 10 seconds long."})
        if a[0] == b[0]:
            issues.append({"line": 0, "level": "error", "message": f"Two chapters start at {_ts(a[0])}."})
    if p["video_length"].strip():
        v = _parse_ts(p["video_length"].strip())
        if v is None:
            raise err("INVALID_TIME", "The video length must look like 15:00 or 1:05:00.")
        if items[-1][0] >= v:
            issues.append({"line": 0, "level": "error", "message": "The last chapter starts after the end of the video."})
        elif v - items[-1][0] < 10:
            issues.append({"line": 0, "level": "error", "message": "The last chapter is shorter than 10 seconds."})
    long = items[-1][0] >= 3600
    fmt = lambda t: (f"{t // 3600}:{t % 3600 // 60:02d}:{t % 60:02d}" if long else f"{t // 60}:{t % 60:02d}")
    block = "\n".join(f"{fmt(t)} {title}" for t, title in items)
    errs = sum(1 for x in issues if x["level"] == "error")
    return rep(p, {"answer": "Chapters are valid" if not errs else f"{errs} problem(s) found", "chapters": len(items), "valid": "yes" if not errs else "no", "problems": errs, **({"issues": issues} if issues else {}), "formattedChapters": block}, limits)


# ------------------------------------------------------------------ 10
HANDLE_RULES = {"instagram": (1, 30, r"[a-z0-9._]", "letters, numbers, . and _"), "x": (4, 15, r"[a-z0-9_]", "letters, numbers and _"), "tiktok": (2, 24, r"[a-z0-9._]", "letters, numbers, . and _"),
                "youtube": (3, 30, r"[a-z0-9._-]", "letters, numbers, . _ and -"), "facebook": (5, 50, r"[a-z0-9.]", "letters, numbers and ."), "linkedin": (3, 100, r"[a-z0-9-]", "letters, numbers and -")}


def _handle_ok(h: str, rule):
    lo, hi, cls, _ = rule
    return lo <= len(h) <= hi and re.fullmatch(cls + "+", h) is not None and not h.endswith(".") and ".." not in h and not h.startswith(".")


@tool(CAT, "social-handle-availability-formatter", "text", "Social Handle Generator & Rule Checker", "ឧបករណ៍បង្កើត Handle និងពិនិត្យច្បាប់",
      "Generate clean username ideas from a name and check each one against the length and character rules of six platforms. Availability is not looked up.",
      "បង្កើតគំនិតឈ្មោះអ្នកប្រើស្អាតពីឈ្មោះមួយ ហើយពិនិត្យនីមួយៗតាមច្បាប់ប្រវែង និងតួអក្សរនៃវេទិកា ៦។ មិនពិនិត្យថាអាចប្រើបានឬអត់ទេ។",
      [text("name", "Name or brand", "Shadow Tools", "Your name", "Shadow Tools"), area("extras", "Words to add (one per line)", "official\nhq\napp\nhello", required=False), num("count", "How many ideas", 12, 1, 40)])
def social_handle_availability_formatter(p, files_in, limits):
    base = re.sub(r"[^a-z0-9]+", "", p["name"].lower().replace("&", "and"))
    dotted = re.sub(r"[^a-z0-9]+", ".", p["name"].lower()).strip(".")
    under = dotted.replace(".", "_")
    if not base:
        raise err("INVALID_NAME", "The name needs at least one letter or number (A to Z, 0 to 9).")
    extras = [re.sub(r"[^a-z0-9]", "", e.lower()) for e in lines_of(p["extras"], cap=40)]
    cands = [base, under, dotted]
    for e in extras:
        if e:
            cands += [base + e, base + "_" + e, e + base, "the" + base if e == "the" else "get" + base] if False else [base + e, base + "_" + e, e + "_" + base]
    cands += ["the" + base, base + "1", base + "_", "real" + base, base + "official"]
    seen, rows = set(), []
    for c in cands:
        if c in seen or not c:
            continue
        seen.add(c)
        row = {"handle": c}
        okc = 0
        for plat, rule in HANDLE_RULES.items():
            ok = _handle_ok(c, rule)
            okc += ok
            row[plat] = "ok" if ok else "no"
        row["works on"] = f"{okc} of 6"
        rows.append(row)
        if len(rows) >= p["count"]:
            break
    rules = [{"platform": k, "length": f"{v[0]} to {v[1]}", "allowed": v[3]} for k, v in HANDLE_RULES.items()]
    return rep(p, {"answer": f"{len(rows)} ideas; {sum(1 for r in rows if r['works on'] == '6 of 6')} work on all six", "ideas": len(rows), "handles": rows, "rules": rules, "note": "Only the format is checked. Open each app to see if the name is free."}, limits)


# ------------------------------------------------------------------ 11
@tool(CAT, "podcast-episode-show-notes-formatter", "text", "Podcast Show Notes Formatter", "ឧបករណ៍រៀបចំ Show Notes Podcast",
      "Turn a title, summary, guests, timestamps, takeaways and links into clean show notes for YouTube, Spotify or an RSS feed.",
      "បម្លែងចំណងជើង សេចក្តីសង្ខេប ភ្ញៀវ timestamp ចំណុចសំខាន់ និងតំណ ទៅជា show notes ស្អាតសម្រាប់ YouTube Spotify ឬ RSS។",
      [text("title", "Episode title", "Episode 12: Building small tools", "Title", "Episode 12: Building small tools"), area("summary", "Summary", "We talk about why small, focused tools win and how to keep them private."),
       area("guests", "Guests (name | link, one per line)", "Sok Dara | https://example.com/dara\nMaly Chan | https://example.com/maly", required=False), area("timestamps", "Timestamps (time title)", "0:00 Welcome\n3:10 Why small tools\n21:45 Privacy\n40:00 Goodbye", required=False),
       area("takeaways", "Key takeaways (one per line)", "Do one job well\nProcess locally when you can\nDelete files quickly", required=False), area("links", "Links (title | link)", "Our website | https://example.com\nNewsletter | https://example.com/news", required=False),
       sel("format", "Format", "youtube", [("youtube", "YouTube description"), ("spotify", "Spotify (plain text)"), ("rss", "RSS / HTML"), ("markdown", "Markdown")])])
def podcast_episode_show_notes_formatter(p, files_in, limits):
    title = p["title"].strip()
    if not title:
        raise err("MISSING_TITLE", "Please enter the episode title.")

    def pairs(src, what):
        out = []
        for ln in lines_of(src, cap=100):
            a, _, b = ln.partition("|")
            b = b.strip()
            if b and not re.match(r"^https?://\S+$", b):
                raise err("INVALID_URL", f"The link in the {what} line '{ln[:40]}' must start with http:// or https://.")
            out.append((a.strip(), b))
        return out
    guests, links = pairs(p["guests"], "guest"), pairs(p["links"], "link")
    stamps = []
    for ln in lines_of(p["timestamps"], cap=100):
        m = re.match(r"^(\d{1,2}(?::\d{1,2}){1,2})\s*[-–—]*\s*(.+)$", ln)
        if not m or _parse_ts(m.group(1)) is None:
            raise err("INVALID_TIMESTAMP", f"'{ln[:40]}' must look like 3:10 Title.")
        stamps.append((_parse_ts(m.group(1)), m.group(2).strip()))
    stamps.sort()
    fmt = lambda t: (f"{t // 3600}:{t % 3600 // 60:02d}:{t % 60:02d}" if t >= 3600 else f"{t // 60}:{t % 60:02d}")
    take = lines_of(p["takeaways"], cap=50)
    summ = p["summary"].strip()
    f = p["format"]
    e = htmllib.escape
    if f == "rss":
        o = [f"<p>{e(summ)}</p>"] if summ else []
        if guests:
            o.append("<h3>Guests</h3><ul>" + "".join(f'<li><a href="{e(u)}">{e(n)}</a></li>' if u else f"<li>{e(n)}</li>" for n, u in guests) + "</ul>")
        if take:
            o.append("<h3>Key takeaways</h3><ul>" + "".join(f"<li>{e(t)}</li>" for t in take) + "</ul>")
        if stamps:
            o.append("<h3>Timestamps</h3><ul>" + "".join(f"<li>{fmt(t)} {e(n)}</li>" for t, n in stamps) + "</ul>")
        if links:
            o.append("<h3>Links</h3><ul>" + "".join(f'<li><a href="{e(u)}">{e(n)}</a></li>' if u else f"<li>{e(n)}</li>" for n, u in links) + "</ul>")
        body = "\n".join(o)
    else:
        h = (lambda s: f"## {s}") if f == "markdown" else (lambda s: s.upper() if f == "youtube" else s)
        bul = "- " if f == "markdown" else "• "
        o = [f"# {title}" if f == "markdown" else title, "", summ] if summ else [f"# {title}" if f == "markdown" else title]
        if guests:
            o += ["", h("Guests")] + [(f"{bul}[{n}]({u})" if f == "markdown" and u else f"{bul}{n}" + (f": {u}" if u else "")) for n, u in guests]
        if take:
            o += ["", h("Key takeaways")] + [bul + t for t in take]
        if stamps:
            o += ["", h("Timestamps")] + [f"{fmt(t)} {n}" for t, n in stamps]
        if links:
            o += ["", h("Links")] + [(f"{bul}[{n}]({u})" if f == "markdown" and u else f"{bul}{n}" + (f": {u}" if u else "")) for n, u in links]
        body = "\n".join(o)
    return rep(p, {"answer": f"Show notes ({f}), {len(body)} characters", "format": f, "characters": len(body), "guests": len(guests), "timestamps": len(stamps), "links": len(links), "showNotes": body}, limits)


# ------------------------------------------------------------------ 12
@tool(CAT, "link-in-bio-static-html-generator", "image", "Link-in-Bio Page Generator", "ឧបករណ៍បង្កើតទំព័រ Link-in-Bio",
      "Create one self-contained, mobile-friendly link-in-bio HTML page with your name, bio and buttons, ready to upload anywhere.",
      "បង្កើតទំព័រ HTML link-in-bio មួយឯកសារ ដែលស័ក្តិសមទូរស័ព្ទ ជាមួយឈ្មោះ bio និងប៊ូតុង ត្រៀមផ្ទុកឡើងគ្រប់ទីកន្លែង។",
      [text("name", "Name", "Shadow Tools", "Your name", "Shadow Tools"), text("bio", "Short bio", "Free, private online tools.", "", "Free, private online tools."), text("avatar", "Picture address (optional)", "", "https://example.com/me.jpg", ""),
       area("links", "Buttons (label | link, one per line)", "Website | https://example.com\nInstagram | https://instagram.com/example\nEmail me | mailto:hello@example.com"), sel("theme", "Look", "light", [("light", "Light"), ("dark", "Dark"), ("gradient", "Gradient")]),
       text("accent", "Button colour", "#2563EB", "#2563EB", "#2563EB")], None, "html")
def link_in_bio_static_html_generator(p, files_in, limits):
    name = p["name"].strip()
    if not name:
        raise err("MISSING_NAME", "Please enter a name.")
    acc = p["accent"].strip()
    if not re.fullmatch(r"#[0-9A-Fa-f]{6}", acc):
        raise err("INVALID_COLOR", "The button colour must look like #2563EB.")
    av = p["avatar"].strip()
    if av and not re.match(r"^https://\S+$", av):
        raise err("INVALID_URL", "The picture address must start with https://.")
    e = htmllib.escape
    btns = []
    for ln in lines_of(p["links"], cap=30):
        lab, _, url = ln.partition("|")
        lab, url = lab.strip(), url.strip()
        if not lab or not re.match(r"^(https?://|mailto:|tel:)[^\s\"'<>]+$", url, re.I):
            raise err("INVALID_LINK", f"'{ln[:40]}' must look like: Label | https://link (mailto: and tel: also work).")
        btns.append(f'<a class="b" href="{e(url, True)}" rel="noopener noreferrer" target="_blank">{e(lab)}</a>')
    if not btns:
        raise err("NO_LINKS", "Add at least one button.")
    bg, fg, card = {"light": ("#F3F4F6", "#111827", "#FFFFFF"), "dark": ("#0B1220", "#F9FAFB", "#1F2937"), "gradient": ("linear-gradient(135deg,#6366F1,#EC4899)", "#FFFFFF", "rgba(255,255,255,.18)")}[p["theme"]]
    html = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(name)}</title>
<style>*{{box-sizing:border-box}}body{{margin:0;min-height:100vh;display:flex;justify-content:center;background:{bg};color:{fg};font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}}
main{{width:100%;max-width:480px;padding:48px 20px;text-align:center}}img{{width:96px;height:96px;border-radius:50%;object-fit:cover}}h1{{margin:12px 0 4px;font-size:1.5rem}}p{{margin:0 0 24px;opacity:.8}}
.b{{display:block;margin:12px 0;padding:14px 18px;border-radius:12px;background:{acc};color:#fff;text-decoration:none;font-weight:600}}.b:hover{{filter:brightness(1.1)}}</style></head>
<body><main>{f'<img src="{e(av, True)}" alt="{e(name)}">' if av else ''}<h1>{e(name)}</h1>{f'<p>{e(p["bio"].strip())}</p>' if p["bio"].strip() else ''}
{chr(10).join(btns)}
</main></body></html>
"""
    return binary(p, html.encode("utf-8"), "link-in-bio.html", "text/html", limits, {"buttons": len(btns), "theme": p["theme"], "fileBytes": len(html.encode()), "selfContained": "yes"})


# ------------------------------------------------------------------ 13
def _wrap(d, s, f, maxw):
    words, lines, cur = s.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if text_size(d, t, f)[0] <= maxw or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


@tool(CAT, "og-social-share-preview-card-maker", "image", "Share Preview Card Maker", "ឧបករណ៍បង្កើតកាត Preview ចែករំលែក",
      "Make a 1200 x 630 PNG share banner with your title, subtitle, brand name and brand colour for link previews.",
      "បង្កើតបដាចែករំលែក PNG ទំហំ ១២០០ x ៦៣០ ជាមួយចំណងជើង ចំណងជើងរង ឈ្មោះម៉ាក និងពណ៌ម៉ាក សម្រាប់ link preview។",
      [text("title", "Title", "Free tools that respect your privacy", "Title", "Free tools that respect your privacy"), text("subtitle", "Subtitle", "Convert, compress and edit in seconds", "", "Convert, compress and edit in seconds"), text("brand", "Brand name", "ShadowTools", "", "ShadowTools"),
       text("color", "Brand colour", "#2563EB", "#2563EB", "#2563EB"), text("text_color", "Text colour", "#FFFFFF", "#FFFFFF", "#FFFFFF"), sel("style", "Background", "gradient", [("solid", "Solid"), ("gradient", "Gradient"), ("stripe", "Side stripe")]),
       sel("align", "Text alignment", "left", [("left", "Left"), ("center", "Centre")])], None, "png")
def og_social_share_preview_card_maker(p, files_in, limits):
    title = p["title"].strip()
    if not title:
        raise err("MISSING_TITLE", "Please enter a title.")
    c, tc = hex_rgba(p["color"], (37, 99, 235, 255)), hex_rgba(p["text_color"], (255, 255, 255, 255))
    W, H = 1200, 630
    im = Image.new("RGBA", (W, H), c)
    d = ImageDraw.Draw(im)
    if p["style"] == "gradient":
        for y in range(H):
            k = y / H
            d.line((0, y, W, y), fill=tuple(int(c[i] * (1 - 0.45 * k)) for i in range(3)) + (255,))
    elif p["style"] == "stripe":
        im = Image.new("RGBA", (W, H), (255, 255, 255, 255) if sum(tc[:3]) > 600 else (255, 255, 255, 255))
        d = ImageDraw.Draw(im)
        d.rectangle((0, 0, 36, H), fill=c)
        tc = (17, 24, 39, 255) if sum(tc[:3]) > 600 else tc
    pad = 90
    maxw = W - 2 * pad
    size = 84
    while size > 36:
        ft = font(size)
        lines = _wrap(d, title, ft, maxw)
        if len(lines) <= 3 and all(text_size(d, l, ft)[0] <= maxw for l in lines):
            break
        size -= 4
    ft = font(size)
    lines = _wrap(d, title, ft, maxw)[:3]
    sub = p["subtitle"].strip()
    sf = font(36)
    th = len(lines) * int(size * 1.2) + (60 if sub else 0)
    y = (H - th) // 2 - 10
    for ln in lines:
        w, _ = text_size(d, ln, ft)
        d.text(((W - w) // 2 if p["align"] == "center" else pad, y), ln, font=ft, fill=tc)
        y += int(size * 1.2)
    if sub:
        sub = _wrap(d, sub, sf, maxw)[0]
        w, _ = text_size(d, sub, sf)
        d.text(((W - w) // 2 if p["align"] == "center" else pad, y + 14), sub, font=sf, fill=tc[:3] + (210,))
    if p["brand"].strip():
        bf = font(32)
        w, _ = text_size(d, p["brand"].strip(), bf)
        d.text(((W - w) // 2 if p["align"] == "center" else pad, H - 80), p["brand"].strip(), font=bf, fill=tc)
    data, _, mime = _encode(im, "png")
    return binary(p, data, "share-preview.png", mime, limits, {"size": "1200x630", "titleLines": len(lines), "titleFontSize": size})


# ------------------------------------------------------------------ 14
def _d(v: float) -> Decimal:
    try:
        return Decimal(str(v))
    except InvalidOperation:
        raise err("INVALID_NUMBER", "A number could not be read.") from None


@tool(CAT, "social-engagement-rate-calculator", "calc", "Engagement Rate Calculator", "ឧបករណ៍គណនាអត្រា Engagement",
      "Work out engagement rate by followers, reach and impressions, plus CPM, cost per engagement, cost per click and ROAS.",
      "គណនាអត្រា engagement តាមអ្នកតាមដាន ការឈានដល់ និងការបង្ហាញ ព្រមទាំង CPM តម្លៃក្នុងមួយ engagement តម្លៃក្នុងមួយចុច និង ROAS។",
      [num("followers", "Followers", 12000, 0, 2000000000), num("reach", "Reach (people who saw it)", 8000, 0, 2000000000), num("impressions", "Impressions (total views)", 10000, 0, 2000000000), num("likes", "Likes or reactions", 600, 0, 2000000000),
       num("comments", "Comments", 45, 0, 2000000000), num("shares", "Shares or reposts", 30, 0, 2000000000), num("saves", "Saves", 55, 0, 2000000000), num("clicks", "Link clicks", 120, 0, 2000000000), num("spend", "Ad spend ($)", 150.0, 0, 1000000000),
       num("revenue", "Revenue from the post ($)", 600.0, 0, 1000000000)], None, "json")
def social_engagement_rate_calculator(p, files_in, limits):
    eng = _d(p["likes"]) + _d(p["comments"]) + _d(p["shares"]) + _d(p["saves"])
    q = lambda v, n="0.01": str(v.quantize(Decimal(n), ROUND_HALF_UP))
    pct = lambda num_, den: (q(num_ / den * 100) + "%") if den else "n/a (divide by zero)"
    cost = lambda den, mult=1: ("$" + q(_d(p["spend"]) / den * mult)) if den and p["spend"] else ("n/a" if not p["spend"] else "n/a (no one to divide by)")
    rows = [{"measure": "Engagement rate by followers", "value": pct(eng, _d(p["followers"]))}, {"measure": "Engagement rate by reach", "value": pct(eng, _d(p["reach"]))}, {"measure": "Engagement rate by impressions", "value": pct(eng, _d(p["impressions"]))},
            {"measure": "Click-through rate (clicks / impressions)", "value": pct(_d(p["clicks"]), _d(p["impressions"]))}, {"measure": "CPM (cost per 1,000 impressions)", "value": cost(_d(p["impressions"]), 1000)},
            {"measure": "Cost per engagement (CPE)", "value": cost(eng)}, {"measure": "Cost per click (CPC)", "value": cost(_d(p["clicks"]))},
            {"measure": "ROAS (revenue / spend)", "value": (q(_d(p["revenue"]) / _d(p["spend"])) + "x") if p["spend"] else "n/a (no spend)"}]
    verdict = "no followers given"
    if p["followers"]:
        r = float(eng / _d(p["followers"]) * 100)
        verdict = "excellent" if r >= 6 else "good" if r >= 3 else "average" if r >= 1 else "low"
    return rep(p, {"answer": f"{q(eng / _d(p['followers']) * 100) + '%' if p['followers'] else 'n/a'} engagement by followers ({verdict})", "totalEngagements": int(eng), "engagementRateByFollowers": rows[0]["value"], "engagementRateByReach": rows[1]["value"],
                   "engagementRateByImpressions": rows[2]["value"], "level": verdict, "measures": rows}, limits)


# ================================================================== top-up: tools 15-20
@tool(CAT, "social-poll-question-card-maker", "image", "Poll Question Card Maker", "ឧបករណ៍បង្កើតកាតសំណួរ Poll",
      "Make a 1080 x 1080 poll card with your question and 2 to 4 answer choices, ready to post as an image.",
      "បង្កើតកាត poll ទំហំ ១០៨០ x ១០៨០ ជាមួយសំណួរ និងជម្រើសចម្លើយ ២ ទៅ ៤ ដើម្បីបង្ហោះជារូបភាព។",
      [text("question", "Question", "Which tool do you use most?", "Your question", "Which tool do you use most?"), area("choices", "Choices (one per line, 2 to 4)", "PDF tools\nImage tools\nQR tools\nVideo tools"),
       text("color", "Brand colour", "#2563EB", "#2563EB", "#2563EB"), text("footer", "Footer text", "Vote in the comments", "", "Vote in the comments"), sel("theme", "Theme", "light", [("light", "Light"), ("dark", "Dark")])], None, "png")
def social_poll_question_card_maker(p, files_in, limits):
    q = p["question"].strip()
    if not q:
        raise err("MISSING_QUESTION", "Please enter a question.")
    ch = lines_of(p["choices"], cap=10)
    if not 2 <= len(ch) <= 4:
        raise err("CHOICE_COUNT", "Give between 2 and 4 choices, one per line.")
    c = hex_rgba(p["color"], (37, 99, 235, 255))
    dark = p["theme"] == "dark"
    bg, fg = ((17, 24, 39, 255), (243, 244, 246, 255)) if dark else ((255, 255, 255, 255), (17, 24, 39, 255))
    W = H = 1080
    im = Image.new("RGBA", (W, H), bg)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W, 24), fill=c)
    pad = 80
    size = 76
    while size > 36:
        ft = font(size)
        ql = _wrap(d, q, ft, W - 2 * pad)
        if len(ql) <= 4:
            break
        size -= 4
    ft = font(size)
    ql = _wrap(d, q, ft, W - 2 * pad)[:4]
    y = 100
    for ln in ql:
        d.text((pad, y), ln, font=ft, fill=fg)
        y += int(size * 1.25)
    y = max(y + 40, 400)
    bh = min(120, (H - 140 - y) // len(ch) - 20)
    cf = font(40)
    for i, t in enumerate(ch):
        d.rounded_rectangle((pad, y, W - pad, y + bh), 24, outline=c, width=5, fill=c[:3] + (30,))
        d.ellipse((pad + 28, y + bh // 2 - 18, pad + 64, y + bh // 2 + 18), outline=c, width=5)
        d.text((pad + 96, y + bh // 2 - 24), _wrap(d, t, cf, W - 2 * pad - 130)[0], font=cf, fill=fg)
        y += bh + 20
    if p["footer"].strip():
        ff = font(32)
        w, _ = text_size(d, p["footer"].strip(), ff)
        d.text(((W - w) // 2, H - 80), p["footer"].strip(), font=ff, fill=fg[:3] + (170,))
    data, _, mime = _encode(im, "png")
    return binary(p, data, "poll-card.png", mime, limits, {"size": "1080x1080", "choices": len(ch), "questionLines": len(ql)})


@tool(CAT, "youtube-title-description-previewer", "text", "YouTube Title & Description Previewer", "ឧបករណ៍មើលជាមុនចំណងជើង និងការពិពណ៌នា YouTube",
      "See where a YouTube title and description get cut off in search, on a phone and on the watch page, with a length score.",
      "មើលកន្លែងដែលចំណងជើង និងការពិពណ៌នា YouTube ត្រូវកាត់ក្នុងការស្វែងរក លើទូរស័ព្ទ និងទំព័រមើល ជាមួយពិន្ទុប្រវែង។",
      [text("title", "Video title", "How to compress a PDF without losing quality (2026 guide)", "Video title", "How to compress a PDF without losing quality (2026 guide)"),
       area("description", "Description", "In this video you will learn how to shrink a PDF in seconds.\nLinks and chapters are below.\n00:00 Intro", required=False)])
def youtube_title_description_previewer(p, files_in, limits):
    t = p["title"].strip()
    if not t:
        raise err("MISSING_TITLE", "Please enter a video title.")
    if len(t) > 100:
        raise err("TITLE_TOO_LONG", f"YouTube titles can be at most 100 characters. Yours has {len(t)}.")
    desc = p["description"].strip()
    cut = lambda s, n: s if len(s) <= n else s[:n - 1].rstrip() + "…"
    first = desc.replace("\n", " ")
    score = 100 - (0 if len(t) <= 60 else min(40, (len(t) - 60) * 2)) - (0 if len(t) >= 30 else (30 - len(t)))
    return rep(p, {"answer": f"{len(t)} characters in the title; {'fully visible' if len(t) <= 60 else 'cut off in search'}", "titleLength": len(t), "titleSearchPreview": cut(t, 60), "titleMobilePreview": cut(t, 70), "titleFullyVisibleInSearch": "yes" if len(t) <= 60 else "no",
                "lengthScore": max(0, score), "descriptionLength": len(desc), "descriptionSearchSnippet": cut(first, 157) if desc else "(no description)", "descriptionBeforeShowMore": cut(first, 100) if desc else "(no description)",
                "tips": ["Put the main keyword in the first 60 characters.", "Put the most important sentence and link in the first 100 characters of the description."] + (["The title is under 30 characters; add detail."] if len(t) < 30 else [])}, limits)


@tool(CAT, "tiktok-reel-safe-zone-overlay", "image", "TikTok & Reels Safe Zone Overlay", "ឧបករណ៍ដាក់តំបន់សុវត្ថិភាព TikTok និង Reels",
      "Lay the TikTok, Reels and Shorts interface danger zones on a 1080 x 1920 picture so text and faces stay visible.",
      "ដាក់តំបន់ប្រថុយ interface របស់ TikTok, Reels និង Shorts លើរូបភាព ១០៨០ x ១៩២០ ដើម្បីឱ្យអក្សរ និងមុខនៅតែមើលឃើញ។",
      [sel("platform", "Platform", "tiktok", [("tiktok", "TikTok"), ("reels", "Instagram Reels"), ("shorts", "YouTube Shorts")]), sel("fit", "Fit picture", "crop", [("crop", "Fill (crop edges)"), ("pad", "Show whole picture")]), sel("format", "Result", "png", OUT)], IMG, "png|jpg")
def tiktok_reel_safe_zone_overlay(p, files_in, limits):
    zones = {"tiktok": (130, 450, 140, 40), "reels": (220, 420, 120, 40), "shorts": (140, 480, 130, 40)}[p["platform"]]
    top, bot, right, left = zones
    base = _fit(_open(files_in), 1080, 1920, p["fit"], bg=(0, 0, 0, 255))
    ov = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    red, f = (220, 38, 38, 120), font(30)
    d.rectangle((0, 0, 1080, top), fill=red)
    d.rectangle((0, 1920 - bot, 1080, 1920), fill=red)
    d.rectangle((1080 - right, top, 1080, 1920 - bot), fill=red)
    d.rectangle((0, top, left, 1920 - bot), fill=(220, 38, 38, 60))
    d.rectangle((left, top, 1080 - right, 1920 - bot), outline=(16, 185, 129, 255), width=6)
    d.text((left + 14, top + 12), "safe zone", font=f, fill=(16, 185, 129, 255))
    d.text((20, 1920 - bot + 14), "caption, name and music", font=f, fill=(255, 255, 255, 255))
    d.text((1080 - right + 6, top + 12), "like", font=f, fill=(255, 255, 255, 255))
    base.alpha_composite(ov)
    data, ext, mime = _encode(base, p["format"])
    return binary(p, data, f"{xkit.stem_of(files_in, 'video-frame')}-safe-zone.{ext}", mime, limits, {"size": "1080x1920", "platform": p["platform"], "safeArea": f"{1080 - left - right}x{1920 - top - bot}", "topDanger": top, "bottomDanger": bot, "rightDanger": right})


_BOLD = {**{chr(65 + i): chr(0x1D5D4 + i) for i in range(26)}, **{chr(97 + i): chr(0x1D5EE + i) for i in range(26)}, **{chr(48 + i): chr(0x1D7EC + i) for i in range(10)}}


@tool(CAT, "linkedin-post-hook-formatter", "text", "LinkedIn Post Hook Formatter", "ឧបករណ៍រៀបចំ Hook ប៉ុស្តិ៍ LinkedIn",
      "Format a LinkedIn post with short lines, see exactly what shows before 'see more', and score your opening hook.",
      "រៀបចំប៉ុស្តិ៍ LinkedIn ជាមួយបន្ទាត់ខ្លី មើលអ្វីដែលបង្ហាញមុន 'see more' និងផ្តល់ពិន្ទុ hook ដំបូង។",
      [area("post", "Your post", "I deleted 3 meetings last week. Here is what happened. Our team got two hours back every day and shipped faster. The lesson: protect focus time first."),
       boolean("split", "Put each sentence on its own line", True), boolean("bold_hook", "Make the first line bold (Unicode)", False)])
def linkedin_post_hook_formatter(p, files_in, limits):
    raw = p["post"].strip()
    if not raw:
        raise err("EMPTY_INPUT", "Please paste your post.")
    if len(raw) > 3000:
        raise err("POST_TOO_LONG", f"LinkedIn posts can be at most 3,000 characters. Yours has {len(raw)}.")
    if p["split"]:
        paras = [re.sub(r"\s+", " ", x).strip() for x in re.split(r"\n\s*\n", raw)]
        out = []
        for para in paras:
            out.append("\n".join(s.strip() for s in re.split(r"(?<=[.!?])\s+", para) if s.strip()))
        text_ = "\n\n".join(out)
    else:
        text_ = raw
    first = text_.split("\n")[0]
    if p["bold_hook"]:
        text_ = "".join(_BOLD.get(ch, ch) for ch in first) + text_[len(first):]
    plain_first = first
    fold = text_[:210]
    lines3 = "\n".join(text_.split("\n")[:3])
    shown = fold if len(lines3) > len(fold) else lines3
    hook = 100
    if len(plain_first) > 140:
        hook -= 25
    if len(plain_first) < 20:
        hook -= 20
    if not re.search(r"\d|\?|:", plain_first):
        hook -= 15
    fit_note = "the whole post fits above see more" if len(text_) <= len(shown) else f"the post is cut after about {len(shown)} characters"
    return rep(p, {"answer": f"{len(text_)} characters; {fit_note}", "formattedPost": text_, "characters": len(text_), "lines": len(text_.split("\n")),
                "visibleBeforeSeeMore": shown, "firstLineLength": len(plain_first), "hookScore": max(0, hook), "tip": "Open with a number, a question or a bold claim in under 140 characters."}, limits)


@tool(CAT, "whatsapp-telegram-link-generator", "text", "WhatsApp & Telegram Link Generator", "ឧបករណ៍បង្កើតតំណ WhatsApp និង Telegram",
      "Create click-to-chat links for WhatsApp and Telegram with a ready-made message, and share links for any page.",
      "បង្កើតតំណ click-to-chat សម្រាប់ WhatsApp និង Telegram ជាមួយសារដែលរៀបចំរួច និងតំណចែករំលែកសម្រាប់ទំព័រណាមួយ។",
      [text("phone", "Phone number with country code", "+855 12 345 678", "+855 12 345 678", "+855 12 345 678"), text("username", "Telegram username (optional)", "shadowtools", "username", "shadowtools"),
       text("message", "Ready-made message", "Hello! I found you on the website.", "Hello", "Hello! I found you on the website."), text("share_url", "Page to share (optional)", "https://example.com", "https://", "https://example.com")])
def whatsapp_telegram_link_generator(p, files_in, limits):
    from urllib.parse import quote
    phone = re.sub(r"[\s\-().]", "", p["phone"].strip())
    msg = p["message"].strip()
    out: dict = {}
    if phone:
        if not re.fullmatch(r"\+?\d{7,15}", phone):
            raise err("INVALID_PHONE", "Use digits with the country code, for example +855 12 345 678 (7 to 15 digits).")
        digits = phone[2:] if phone.startswith("00") else phone.lstrip("+")
        out["whatsappLink"] = f"https://wa.me/{digits}" + (f"?text={quote(msg, safe='')}" if msg else "")
        out["whatsappApiLink"] = f"https://api.whatsapp.com/send?phone={digits}" + (f"&text={quote(msg, safe='')}" if msg else "")
        out["phoneDigits"] = digits
    u = p["username"].strip().lstrip("@")
    if u:
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{4,31}", u):
            raise err("INVALID_USERNAME", "Telegram usernames are 5 to 32 characters: letters, numbers and _, starting with a letter.")
        out["telegramLink"] = f"https://t.me/{u}" + (f"?text={quote(msg, safe='')}" if msg else "")
    su = p["share_url"].strip()
    if su:
        if not re.match(r"https?://[^\s/]+", su):
            raise err("INVALID_URL", "The page address must start with http:// or https://.")
        out["telegramShareLink"] = f"https://t.me/share/url?url={quote(su, safe='')}" + (f"&text={quote(msg, safe='')}" if msg else "")
        out["whatsappShareLink"] = f"https://wa.me/?text={quote((msg + ' ' if msg else '') + su, safe='')}"
    if not out:
        raise err("EMPTY_INPUT", "Enter a phone number, a Telegram username or a page address.")
    out["answer"] = f"{len([k for k in out if k.endswith('Link')])} link(s) created"
    return rep(p, out, limits)


@tool(CAT, "social-content-calendar-csv-generator", "text", "Social Content Calendar CSV Generator", "ឧបករណ៍បង្កើតប្រតិទិនខ្លឹមសារ CSV",
      "Build a posting calendar CSV for any number of weeks: dates, platforms and a rotating list of content themes you can open in Excel.",
      "បង្កើតប្រតិទិនបង្ហោះ CSV សម្រាប់ចំនួនសប្តាហ៍ណាមួយ៖ កាលបរិច្ឆេទ វេទិកា និងប្រធានបទខ្លឹមសារវិលជុំ ដែលអាចបើកក្នុង Excel។",
      [text("start", "Start date (YYYY-MM-DD)", "2027-01-04", "2027-01-04", "2027-01-04"), num("weeks", "Weeks", 4, 1, 26), area("platforms", "Platforms (one per line)", "Facebook\nInstagram\nTikTok"), area("themes", "Content themes (one per line)", "Tip\nBehind the scenes\nCustomer story\nPromotion"),
       sel("days", "Days to post", "weekdays", [("weekdays", "Monday to Friday"), ("mwf", "Mon, Wed, Fri"), ("daily", "Every day")]), text("time", "Posting time (HH:MM)", "09:00", "09:00", "09:00")], None, "csv")
def social_content_calendar_csv_generator(p, files_in, limits):
    import csv
    import datetime as dt
    try:
        d0 = dt.date.fromisoformat(p["start"].strip())
    except ValueError:
        raise err("INVALID_DATE", "Write the start date as YYYY-MM-DD, for example 2027-01-04.") from None
    if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", p["time"].strip()):
        raise err("INVALID_TIME", "Write the time as HH:MM, for example 09:00.")
    plats, themes = lines_of(p["platforms"], cap=10), lines_of(p["themes"], cap=20)
    if not plats or not themes:
        raise err("EMPTY_INPUT", "Add at least one platform and one theme.")
    allowed = {"weekdays": {0, 1, 2, 3, 4}, "mwf": {0, 2, 4}, "daily": set(range(7))}[p["days"]]
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["Date", "Weekday", "Time", "Platform", "Theme", "Caption draft", "Status"])
    n = 0
    for i in range(p["weeks"] * 7):
        d = d0 + dt.timedelta(days=i)
        if d.weekday() in allowed:
            w.writerow([d.isoformat(), d.strftime("%A"), p["time"].strip(), plats[n % len(plats)], themes[n % len(themes)], "", "Planned"])
            n += 1
    return binary(p, ("﻿" + buf.getvalue()).encode("utf-8"), "content-calendar.csv", "text/csv", limits, {"posts": n, "weeks": p["weeks"], "firstDate": d0.isoformat(), "lastDate": (d0 + dt.timedelta(days=p["weeks"] * 7 - 1)).isoformat(), "platforms": len(plats), "themes": len(themes)})
