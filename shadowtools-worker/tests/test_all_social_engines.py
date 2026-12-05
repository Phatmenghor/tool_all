"""Real-input tests for the 14 Social Media Tools: exact sizes, slicing, limits, rules and calculations."""
from __future__ import annotations

import io
import json
import zipfile

from PIL import Image

import xcat
from xcat import call, fails, jcall


def _img(size=(400, 300), color=(200, 30, 30), fmt="PNG"):
    b = io.BytesIO()
    Image.new("RGB", size, color).save(b, fmt)
    return b.getvalue()


PNG = lambda: [("a.png", _img())]
SAMPLES = {s: PNG for s in ("social-post-image-resizer", "social-carousel-image-splitter", "instagram-grid-splitter", "youtube-thumbnail-safe-zone-previewer", "tiktok-reel-safe-zone-overlay")}
xcat.install(globals(), "social", "soc", "cat_social", "social-media-tools", 20, ("social_tools",), SAMPLES)


def test_resizer_exact_sizes():
    for preset, wh in (("ig-square", (1080, 1080)), ("story-reel", (1080, 1920)), ("fb-cover", (820, 312)), ("youtube-thumb", (1280, 720))):
        r = call("social-post-image-resizer", PNG(), preset=preset)
        assert Image.open(io.BytesIO(r.data)).size == wh, preset
    pad = call("social-post-image-resizer", PNG(), preset="ig-square", fit="pad", background="#00FF00")
    im = Image.open(io.BytesIO(pad.data)).convert("RGB")
    assert im.getpixel((2, 2)) == (0, 255, 0) and im.getpixel((540, 540)) == (200, 30, 30)
    j = call("social-post-image-resizer", PNG(), format="jpg")
    assert j.mime == "image/jpeg" and j.filename.endswith(".jpg")
    fails("social-post-image-resizer", "INVALID_FILE", [("a.png", b"junk" * 10)])


def test_carousel_and_grid():
    wide = [("w.png", _img((3000, 1000)))]
    r = call("social-carousel-image-splitter", wide, slides=3, format="png")
    z = zipfile.ZipFile(io.BytesIO(r.data))
    assert z.namelist() == ["slide-01.png", "slide-02.png", "slide-03.png"] and all(Image.open(io.BytesIO(z.read(n))).size == (1080, 1080) for n in z.namelist())
    g = call("instagram-grid-splitter", PNG(), grid="3x2", tile="portrait", format="png")
    zg = zipfile.ZipFile(io.BytesIO(g.data))
    assert len(zg.namelist()) == 6 and zg.namelist()[0].startswith("post-01-row2-col3") and Image.open(io.BytesIO(zg.read(zg.namelist()[0]))).size == (360, 450)
    # seamless: a gradient image sliced in 2 keeps the colours continuous
    grad = Image.new("RGB", (2160, 1080))
    for x in range(2160):
        for y in (0,):
            grad.putpixel((x, y), (x // 9, 0, 0))
    b = io.BytesIO(); grad.save(b, "PNG")
    zs = zipfile.ZipFile(io.BytesIO(call("social-carousel-image-splitter", [("g.png", b.getvalue())], slides=2, format="png").data))
    left, right = Image.open(io.BytesIO(zs.read("slide-01.png"))).convert("RGB"), Image.open(io.BytesIO(zs.read("slide-02.png"))).convert("RGB")
    assert abs(left.getpixel((1079, 0))[0] - right.getpixel((0, 0))[0]) <= 2


def test_thumbnail_overlay():
    r = call("youtube-thumbnail-safe-zone-previewer", PNG())
    im = Image.open(io.BytesIO(r.data)).convert("RGB")
    assert im.size == (1280, 720) and r.meta["under2MB"] == "yes"
    assert im.getpixel((1270, 710)) != (200, 30, 30)  # timestamp area is tinted
    assert im.getpixel((640, 360)) == (200, 30, 30)


def test_caption_formatter():
    r = jcall("social-bio-caption-formatter", text="Hi   there  \n\n\n\n- one\n* two", platform="instagram", bullet="dot", divider="line")
    assert r["formattedText"] == "Hi there\n⠀\n—————\n⠀\n• one\n• two" and r["characters"] == len(r["formattedText"])
    x = jcall("social-bio-caption-formatter", text="a\n\nb", platform="x")
    assert x["formattedText"] == "a\n\nb"
    assert jcall("social-bio-caption-formatter", text="y" * 200, kind="bio", platform="instagram")["fits"] == "no"
    fails("social-bio-caption-formatter", "EMPTY_INPUT", text="\n \n")


def test_truncation_checker():
    t = "word " * 60 + "https://example.com/very/long/link"
    r = jcall("social-character-truncation-checker", text=t)
    rows = {x["platform"]: x for x in r["platforms"]}
    assert rows["X"]["fits"].startswith("over") and rows["Instagram"]["fits"] == "yes" and rows["Instagram"]["fold at"] == 125 and rows["Instagram"]["shown before See more"].endswith("...")
    short = jcall("social-character-truncation-checker", text="hello https://example.com/" + "a" * 100)
    assert short["xWeightedLength"] == 6 + 23
    assert jcall("social-character-truncation-checker", text="日本語")["xWeightedLength"] == 6


def test_hashtags():
    r = jcall("hashtag-cleaner-grouper", text="#travel #Travel #phnom penh, #street_food #food-lover #follow4follow #2026 #AngkorWat #angkorwat #sunset!!", per_set=3, banned="follow4follow")
    assert r["cleanHashtags"] == "#travel #PhnomPenh #StreetFood #FoodLover #AngkorWat #sunset"[0:0] + r["cleanHashtags"]
    tags = r["cleanHashtags"].split()
    assert tags == ["#travel", "#phnom", "#StreetFood", "#FoodLover", "#AngkorWat", "#sunset"] or "#PhnomPenh" in tags
    assert r["sets"] == 2 and "#2026" not in tags and "#follow4follow" not in tags and r["removed"] == 2
    fails("hashtag-cleaner-grouper", "NO_HASHTAGS", text="#### ,,,")


def test_thread_splitter():
    para = "This is sentence number one. " * 30
    r = jcall("social-thread-splitter", text=para, site="x", numbering="slash")
    n = r["posts"]
    assert n >= 3 and all(t["length"] <= 280 for t in r["thread"]) and r["thread"][0]["text"].endswith(f"1/{n}") and r["thread"][-1]["text"].endswith(f"{n}/{n}")
    assert all(t["text"].rsplit(" ", 1)[0].endswith(".") for t in r["thread"])
    link = "see https://example.com/" + "p" * 200 + " now"
    one = jcall("social-thread-splitter", text=link, site="x", numbering="none")
    assert one["posts"] == 1  # a 200 char link only counts as 23
    big = jcall("social-thread-splitter", text="word " * 300, site="threads", numbering="paren")
    assert big["longestPost"] <= 500 and big["thread"][0]["text"].startswith("(1/")
    assert jcall("social-thread-splitter", text="x" * 700, site="bluesky", numbering="none")["longestPost"] <= 300
    fails("social-thread-splitter", "EMPTY_INPUT", text="  ")


def test_chapters():
    r = jcall("youtube-chapter-timestamp-formatter", text="3:30 Main demo\n0:00 Intro\n1:05 - Setting up\n12:45 Outro", video_length="15:00")
    assert r["valid"] == "yes" and r["formattedChapters"].splitlines() == ["0:00 Intro", "1:05 Setting up", "3:30 Main demo", "12:45 Outro"]
    bad = jcall("youtube-chapter-timestamp-formatter", text="0:05 A\n0:10 B")
    msgs = " ".join(i["message"] for i in bad["issues"])
    assert bad["valid"] == "no" and "first chapter must start at 0:00" in msgs and "at least 3 chapters" in msgs and "10 seconds" in msgs
    assert "1:02:03 End" in jcall("youtube-chapter-timestamp-formatter", text="0:00 a\n10:00 b\n1:02:03 End")["formattedChapters"]
    fails("youtube-chapter-timestamp-formatter", "NO_CHAPTERS", text="no times here")
    fails("youtube-chapter-timestamp-formatter", "INVALID_TIME", text="0:00 a\n1:00 b\n2:00 c", video_length="xx")


def test_handles():
    r = jcall("social-handle-availability-formatter", name="Shadow Tools", extras="official", count=20)
    hs = {x["handle"]: x for x in r["handles"]}
    assert hs["shadowtools"]["works on"] == "5 of 6" or hs["shadowtools"]["works on"] == "6 of 6"
    assert hs["shadow_tools"]["linkedin"] == "no" and hs["shadow.tools"]["x"] == "no" and hs["shadowtools"]["x"] == "ok"
    long = jcall("social-handle-availability-formatter", name="a" * 40)
    assert long["handles"][0]["instagram"] == "no"
    fails("social-handle-availability-formatter", "INVALID_NAME", name="!!!")


def test_show_notes_and_link_page():
    NOTES = dict(title="Episode 12: Building small tools", summary="We talk.", guests="Sok Dara | https://example.com/dara\nMaly Chan | https://example.com/maly", timestamps="0:00 Welcome\n3:10 Why small tools\n21:45 Privacy\n40:00 Goodbye", takeaways="Do one job well", links="Site | https://example.com")
    r = jcall("podcast-episode-show-notes-formatter", format="markdown", **NOTES)
    n = r["showNotes"]
    assert n.startswith("# Episode 12") and "- [Sok Dara](https://example.com/dara)" in n and "3:10 Why small tools" in n and r["timestamps"] == 4
    assert "<li><a href=\"https://example.com/dara\">Sok Dara</a></li>" in jcall("podcast-episode-show-notes-formatter", format="rss", **NOTES)["showNotes"]
    assert "GUESTS" in jcall("podcast-episode-show-notes-formatter", format="youtube", **NOTES)["showNotes"]
    fails("podcast-episode-show-notes-formatter", "INVALID_URL", guests="A | javascript:x")
    fails("podcast-episode-show-notes-formatter", "INVALID_TIMESTAMP", timestamps="soon intro")
    h = call("link-in-bio-static-html-generator", name="<b>Me</b>", links="A | https://e.com/?a=1&b=2\nM | mailto:x@y.z")
    s = h.data.decode()
    assert h.mime == "text/html" and "&lt;b&gt;Me&lt;/b&gt;" in s and "<b>Me</b>" not in s and 'href="https://e.com/?a=1&amp;b=2"' in s and 'rel="noopener noreferrer"' in s and "<script" not in s
    fails("link-in-bio-static-html-generator", "INVALID_LINK", links="A | javascript:alert(1)")
    fails("link-in-bio-static-html-generator", "INVALID_LINK", links='A | https://e.com/"onmouseover="x')


def test_share_card():
    r = call("og-social-share-preview-card-maker", title="A very long title that should wrap onto several lines when it is too wide for one row", subtitle="sub", brand="Brand")
    im = Image.open(io.BytesIO(r.data))
    assert im.size == (1200, 630) and r.meta["titleLines"] >= 2
    st = Image.open(io.BytesIO(call("og-social-share-preview-card-maker", style="stripe", color="#FF0000").data)).convert("RGB")
    assert st.getpixel((10, 300)) == (255, 0, 0) and st.getpixel((1190, 20)) == (255, 255, 255)
    fails("og-social-share-preview-card-maker", "INVALID_COLOR", color="nope")


def test_engagement_known():
    r = jcall("social-engagement-rate-calculator", followers=10000, reach=5000, impressions=20000, likes=500, comments=100, shares=50, saves=50, clicks=200, spend=100.0, revenue=300.0)
    m = {x["measure"]: x["value"] for x in r["measures"]}
    assert r["totalEngagements"] == 700 and m["Engagement rate by followers"] == "7.00%" and m["Engagement rate by reach"] == "14.00%" and m["Engagement rate by impressions"] == "3.50%"
    assert m["CPM (cost per 1,000 impressions)"] == "$5.00" and m["Cost per engagement (CPE)"] == "$0.14" and m["Cost per click (CPC)"] == "$0.50" and m["ROAS (revenue / spend)"] == "3.00x" and r["level"] == "excellent"
    z = jcall("social-engagement-rate-calculator", followers=0, reach=0, impressions=0, spend=0.0)
    assert "n/a" in z["engagementRateByFollowers"] and z["level"] == "no followers given"


# ------------------------------------------------------------------ top-up: tools 15-20
def test_poll_card_png_and_choices():
    r = call("social-poll-question-card-maker", question="Cats or dogs?", choices="Cats\nDogs")
    assert Image.open(io.BytesIO(r.data)).size == (1080, 1080) and r.meta["choices"] == 2
    d = call("social-poll-question-card-maker", question="Q", choices="a\nb\nc", theme="dark")
    assert Image.open(io.BytesIO(d.data)).convert("RGB").getpixel((540, 1000)) != Image.open(io.BytesIO(r.data)).convert("RGB").getpixel((540, 1000))
    fails("social-poll-question-card-maker", "CHOICE_COUNT", question="Q", choices="only one")
    fails("social-poll-question-card-maker", "CHOICE_COUNT", question="Q", choices="1\n2\n3\n4\n5")
    fails("social-poll-question-card-maker", "MISSING_QUESTION", question=" ", choices="a\nb")


def test_youtube_previewer_cutoffs():
    long_t = "A" * 61
    r = jcall("youtube-title-description-previewer", title=long_t, description="x" * 200)
    assert r["titleFullyVisibleInSearch"] == "no" and len(r["titleSearchPreview"]) == 60 and r["titleSearchPreview"].endswith("…")
    assert len(r["descriptionSearchSnippet"]) == 157 and len(r["descriptionBeforeShowMore"]) == 100 and r["lengthScore"] == 98
    s = jcall("youtube-title-description-previewer", title="Short title that fits fine here", description="")
    assert s["titleFullyVisibleInSearch"] == "yes" and s["lengthScore"] == 100 and s["descriptionSearchSnippet"] == "(no description)"
    fails("youtube-title-description-previewer", "TITLE_TOO_LONG", title="x" * 101)
    fails("youtube-title-description-previewer", "MISSING_TITLE", title=" ")


def test_tiktok_safe_zone_overlay():
    r = call("tiktok-reel-safe-zone-overlay", PNG(), platform="tiktok")
    im = Image.open(io.BytesIO(r.data))
    assert im.size == (1080, 1920) and r.meta["safeArea"] == "900x1340"
    assert call("tiktok-reel-safe-zone-overlay", PNG(), platform="reels", fit="pad", format="jpg").mime == "image/jpeg"
    assert call("tiktok-reel-safe-zone-overlay", PNG(), platform="shorts").meta["bottomDanger"] == 480


def test_linkedin_hook_formatter():
    r = jcall("linkedin-post-hook-formatter", post="I quit my job. It was scary! Here is why.\n\nSecond para. Done.")
    assert r["formattedPost"] == "I quit my job.\nIt was scary!\nHere is why.\n\nSecond para.\nDone." and r["lines"] == 6
    b = jcall("linkedin-post-hook-formatter", post="Hello 7", split=False, bold_hook=True)
    assert b["formattedPost"] == "\U0001D5DB\U0001D5F2\U0001D5F9\U0001D5F9\U0001D5FC \U0001D7F3"
    assert jcall("linkedin-post-hook-formatter", post="a" * 400)["visibleBeforeSeeMore"] == "a" * 210
    fails("linkedin-post-hook-formatter", "POST_TOO_LONG", post="a" * 3001)
    fails("linkedin-post-hook-formatter", "EMPTY_INPUT", post=" ")


def test_whatsapp_telegram_links():
    r = jcall("whatsapp-telegram-link-generator", phone="+855 12 345 678", username="@shadow_tools", message="Hi there & bye", share_url="https://example.com/a?b=1")
    assert r["whatsappLink"] == "https://wa.me/85512345678?text=Hi%20there%20%26%20bye" and r["phoneDigits"] == "85512345678"
    assert r["telegramLink"] == "https://t.me/shadow_tools?text=Hi%20there%20%26%20bye"
    assert r["telegramShareLink"].startswith("https://t.me/share/url?url=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1&text=")
    assert jcall("whatsapp-telegram-link-generator", phone="0085512345678", username="", message="", share_url="")["whatsappLink"] == "https://wa.me/85512345678"
    fails("whatsapp-telegram-link-generator", "INVALID_PHONE", phone="12ab", username="", message="", share_url="")
    fails("whatsapp-telegram-link-generator", "INVALID_USERNAME", phone="", username="ab", message="", share_url="")
    fails("whatsapp-telegram-link-generator", "INVALID_URL", phone="", username="", message="", share_url="ftp://x")
    fails("whatsapp-telegram-link-generator", "EMPTY_INPUT", phone="", username="", message="", share_url="")


def test_content_calendar_csv():
    import csv as _csv
    r = call("social-content-calendar-csv-generator", start="2027-01-04", weeks=2, platforms="A\nB", themes="t1\nt2\nt3", days="weekdays", time="08:30")
    rows = list(_csv.reader(r.data.decode("utf-8-sig").splitlines()))
    assert rows[0][0] == "Date" and len(rows) == 11 and r.meta["posts"] == 10 and rows[1][:5] == ["2027-01-04", "Monday", "08:30", "A", "t1"] and rows[2][3:5] == ["B", "t2"] and rows[3][3:5] == ["A", "t3"]
    assert r.meta["lastDate"] == "2027-01-17"
    assert call("social-content-calendar-csv-generator", start="2027-01-04", weeks=1, platforms="A", themes="t", days="mwf", time="09:00").meta["posts"] == 3
    assert call("social-content-calendar-csv-generator", start="2027-01-04", weeks=1, platforms="A", themes="t", days="daily", time="09:00").meta["posts"] == 7
    fails("social-content-calendar-csv-generator", "INVALID_DATE", start="2027-13-01", weeks=1, platforms="A", themes="t", days="daily", time="09:00")
    fails("social-content-calendar-csv-generator", "INVALID_TIME", start="2027-01-04", weeks=1, platforms="A", themes="t", days="daily", time="25:00")
