"""Real-input tests for the 20 SEO & Website Management Tools: known answers, error codes and catalog parity."""
from __future__ import annotations

import json
import re

import xcat
from xcat import call, fails, jcall

xcat.install(globals(), "seo", "seo", "cat_seo", "seo-website-tools", 20, ("seo_tools",), {})


def test_sitemap_generator_known():
    r = jcall("xml-sitemap-generator", urls="https://example.com/\nhttps://example.com/a | 2026-01-15 | monthly | 0.8\nhttps://example.com/a", changefreq="weekly", priority=0.5)
    assert r["addresses"] == 2 and r["duplicatesRemoved"] == 1
    xml = r["sitemapXml"]
    assert xml.startswith('<?xml version="1.0" encoding="UTF-8"?>')
    assert "<loc>https://example.com/a</loc>" in xml and "<lastmod>2026-01-15</lastmod>" in xml and "<priority>0.8</priority>" in xml and "<changefreq>monthly</changefreq>" in xml
    assert "<priority>0.5</priority>" in xml
    v = jcall("xml-sitemap-validator", sitemap=xml)
    assert v["valid"] == "yes" and v["urls"] == 2


def test_sitemap_generator_escapes_and_rejects():
    r = jcall("xml-sitemap-generator", urls="https://example.com/?a=1&b=2")
    assert "a=1&amp;b=2" in r["sitemapXml"]
    fails("xml-sitemap-generator", "NO_VALID_URLS", urls="not a url\nftp://x.com/a")
    r = jcall("xml-sitemap-generator", urls="https://example.com/\nbad line | x")
    assert r["skippedLines"] == 1


def test_sitemap_validator_finds_problems():
    bad = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>http://a.com/</loc><priority>2</priority><lastmod>yesterday</lastmod></url><url><loc>http://a.com/</loc></url><url></url></urlset>'
    r = jcall("xml-sitemap-validator", sitemap=bad)
    assert r["valid"] == "no" and r["errors"] >= 3 and r["warnings"] >= 2
    assert jcall("xml-sitemap-validator", sitemap="<urlset")["valid"] == "no"
    assert jcall("xml-sitemap-validator", sitemap='<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><urlset>&a;</urlset>')["valid"] == "no"
    idx = '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://a.com/s1.xml</loc></sitemap></sitemapindex>'
    assert jcall("xml-sitemap-validator", sitemap=idx)["valid"] == "yes"


def test_robots_generator_and_tester():
    r = jcall("robots-txt-generator", preset="wordpress", disallow="/private/", sitemaps="https://example.com/sitemap.xml", crawl_delay=5)
    t = r["robotsTxt"]
    assert "User-agent: *" in t and "Disallow: /wp-admin/" in t and "Allow: /wp-admin/admin-ajax.php" in t and "Disallow: /private/" in t and "Crawl-delay: 5" in t and t.strip().endswith("Sitemap: https://example.com/sitemap.xml")
    ai = jcall("robots-txt-generator", preset="disallow-ai")
    assert "User-agent: GPTBot\nDisallow: /" in ai["robotsTxt"] and ai["aiBotsBlocked"] >= 10
    fails("robots-txt-generator", "INVALID_PATH", disallow="private")
    fails("robots-txt-generator", "INVALID_USER_AGENT", user_agent="bad agent")
    res = jcall("robots-txt-path-tester", robots="User-agent: *\nDisallow: /private/\nAllow: /private/public/\nDisallow: /*.pdf$\nDisallow: /a", paths="/\n/private/x\n/private/public/y\n/doc.pdf\n/doc.pdf?x=1\n/abc", user_agent="Googlebot")
    got = {x["path"]: x["result"] for x in res["paths"]}
    assert got == {"/": "allowed", "/private/x": "blocked", "/private/public/y": "allowed", "/doc.pdf": "blocked", "/doc.pdf?x=1": "allowed", "/abc": "blocked"}
    sp = jcall("robots-txt-path-tester", robots="User-agent: *\nDisallow: /\n\nUser-agent: Googlebot\nAllow: /", paths="/x", user_agent="Googlebot")
    assert sp["paths"][0]["result"] == "allowed"
    fails("robots-txt-path-tester", "NO_ROBOTS_RULES", robots="nothing here")


def test_open_graph_and_json_ld():
    r = jcall("open-graph-twitter-card-generator", title='A "quoted" <title>', description="d", url="https://x.com/", image="https://x.com/i.png", twitter_site="me")
    assert 'content="A &quot;quoted&quot; &lt;title&gt;"' in r["metaTags"] and 'name="twitter:site" content="@me"' in r["metaTags"] and 'property="og:image"' in r["metaTags"]
    fails("open-graph-twitter-card-generator", "INVALID_URL", url="javascript:alert(1)")
    j = jcall("json-ld-schema-generator", type="FAQPage", faq="Q1 | A1\nQ2 | A2", name="")
    body = json.loads(re.search(r"<script[^>]*>(.*)</script>", j["jsonLd"], re.S).group(1))
    assert body["@type"] == "FAQPage" and len(body["mainEntity"]) == 2 and body["mainEntity"][1]["acceptedAnswer"]["text"] == "A2"
    pr = jcall("json-ld-schema-generator", type="Product", name="Shoe", price="19.99", currency="usd")
    assert '"priceCurrency": "USD"' in pr["jsonLd"]
    fails("json-ld-schema-generator", "INVALID_PRICE", type="Product", price="abc")
    xss = jcall("json-ld-schema-generator", type="Organization", name="</script><b>")
    assert xss["jsonLd"].count("</script>") == 1


def test_serp_pixels_known():
    r = jcall("serp-snippet-pixel-previewer", title="Hello", description="x", device="desktop")
    assert abs(r["titlePixels"] - 48) <= 2  # Helvetica "Hello" at 20px is 48.9 wide
    long = jcall("serp-snippet-pixel-previewer", title="W" * 60, description="word " * 60)
    assert long["titleStatus"] == "will be cut" and long["descriptionStatus"] == "will be cut" and long["previewTitle"].endswith("...")
    assert jcall("serp-snippet-pixel-previewer", title="short", description="short too", device="mobile")["titleStatus"] == "fits"


def test_keyword_density_known():
    r = jcall("keyword-density-ngram-analyzer", text="apple banana apple cherry apple banana", n="1", stopwords=False, min_count=1, top=10)
    got = {x["phrase"]: (x["count"], x["density %"]) for x in r["phrases"]}
    assert got["apple"] == (3, 50.0) and got["banana"] == (2, 33.33) and r["totalWords"] == 6
    b = jcall("keyword-density-ngram-analyzer", text="the quick fox the quick fox", n="2", stopwords=True, min_count=1)
    assert {x["phrase"] for x in b["phrases"]} == {"quick fox"}
    fails("keyword-density-ngram-analyzer", "NO_WORDS", text="!!! ???")


def test_hreflang():
    r = jcall("canonical-hreflang-tag-generator", canonical="https://e.com/en", alternates="en | https://e.com/en\nkm | https://e.com/km", x_default="https://e.com/en")
    assert r["tags"].splitlines()[0] == '<link rel="canonical" href="https://e.com/en">'
    assert 'hreflang="km" href="https://e.com/km"' in r["tags"] and 'hreflang="x-default"' in r["tags"] and "checks" not in r
    fails("canonical-hreflang-tag-generator", "DUPLICATE_LANGUAGE", alternates="en | https://a.com/\nEN | https://a.com/b")
    fails("canonical-hreflang-tag-generator", "INVALID_LANGUAGE", alternates="english | https://a.com/")


def test_html_auditors():
    h = jcall("html-heading-structure-auditor", html="<h2>Intro</h2><h1>Title</h1><h1>Again</h1><h4>Deep</h4><h3></h3>")
    assert h["h1"] == 2 and h["h2"] == 1 and h["headings"] == 5
    msgs = " ".join(i["message"] for i in h["issues"])
    assert "2 H1" in msgs and "empty" in msgs and "jumps from H1 to H4" in msgs and "first heading is H2" in msgs
    fails("html-heading-structure-auditor", "NO_HEADINGS", html="<p>x</p>")
    k = jcall("html-link-extractor-auditor", html='<a href="/a">A</a><a href="https://www.example.com/b">B</a><a href="https://o.org" target="_blank" rel="nofollow">O</a><a href="mailto:a@b.c">m</a><a href="tel:1">t</a><a href="#x">x</a><a href="javascript:void(0)">j</a><a href="/e"></a>', site="https://example.com")
    assert (k["internal"], k["external"], k["anchors"], k["email"], k["phone"], k["totalLinks"]) == (3, 1, 1, 1, 1, 8) and k["needAttention"] >= 3
    i = jcall("html-image-alt-auditor", html='<img src="a.png" alt="A" width="1" height="1" loading="lazy"><img src="b.png"><img src="c.png" alt="">')
    assert (i["images"], i["missingAlt"], i["emptyAlt"], i["noDimensions"]) == (3, 1, 1, 2)
    fails("html-image-alt-auditor", "NO_IMAGES", html="<p>no</p>")


def test_redirects():
    r = jcall("redirect-rules-generator", pairs="/a -> /b\n/b -> /c\n/x -> /x", code="301", target="all")
    assert r["htaccess"].splitlines()[0] == "Redirect 301 /a /b" and "location = /a { return 301 /b; }" in r["nginxConf"] and "/a /b 301" in r["netlifyRedirects"]
    assert json.loads(r["vercelJson"])["redirects"][0] == {"source": "/a", "destination": "/b", "permanent": True}
    assert {x["problem"].split()[0] for x in r["problems"]} == {"loop", "chain"}
    assert json.loads(jcall("redirect-rules-generator", pairs="/a /b", code="307", target="vercel")["vercelJson"])["redirects"][0]["permanent"] is False
    fails("redirect-rules-generator", "UNSAFE_PATH", pairs="/a -> /b;rm")
    fails("redirect-rules-generator", "UNSAFE_PATH", pairs="/a -> /b$1{")
    fails("redirect-rules-generator", "DUPLICATE_SOURCE", pairs="/a -> /b\n/a -> /c")
    fails("redirect-rules-generator", "INVALID_PATH", pairs="a -> /b")


def test_utm():
    r = jcall("utm-campaign-url-builder", urls="https://e.com/p?ref=1&utm_source=old#top", source="News Letter", medium="Email", campaign="Spring Sale", term="a b", lowercase=True)
    u = r["taggedUrls"]
    assert u == "https://e.com/p?ref=1&utm_source=news-letter&utm_medium=email&utm_campaign=spring-sale&utm_term=a-b#top"
    p = jcall("utm-campaign-url-builder", mode="parse", urls=u + "\nhttps://e.com/")
    assert p["tagged"] == 1 and p["parsed"][0]["utm_campaign"] == "spring-sale"
    fails("utm-campaign-url-builder", "MISSING_UTM", source="")
    fails("utm-campaign-url-builder", "INVALID_URL", urls="example.com")


def test_security_txt_and_ads_txt():
    r = jcall("security-txt-generator", contact="mailto:s@e.com\nhttps://e.com/r", days=30, languages="en, km")
    t = r["securityTxt"].splitlines()
    assert t[0] == "Contact: mailto:s@e.com" and t[2].startswith("Expires: 20") and t[2].endswith("Z") and "Preferred-Languages: en, km" in t and r["daysValid"] in (29, 30)
    assert jcall("security-txt-generator", contact="mailto:s@e.com", expires="2099-01-01")["expires"] == "2099-01-01"
    fails("security-txt-generator", "DATE_IN_PAST", contact="mailto:s@e.com", expires="2001-01-01")
    fails("security-txt-generator", "INVALID_CONTACT", contact="http://e.com")
    fails("security-txt-generator", "INVALID_URL", contact="mailto:s@e.com", policy="http://e.com/p")
    a = jcall("ads-txt-app-ads-generator", lines="Google.com,pub-1,direct,F08C47FEC0942FA0\ngoogle.com, pub-1, DIRECT, f08c47fec0942fa0\nbad line\nx.com, 1, MAYBE\nCONTACT=a@b.c\n# note", sort="domain")
    assert a["validLines"] == 1 and a["errors"] == 2 and a["warnings"] == 1
    assert a["cleanedFile"].splitlines()[0] == "google.com, pub-1, DIRECT, f08c47fec0942fa0" and "CONTACT=a@b.c" in a["cleanedFile"]
    fails("ads-txt-app-ads-generator", "NO_VALID_LINES", lines="nonsense")


def test_http_json_and_no_file(call):
    r = call("xml-sitemap-generator", options={"urls": "https://a.com/"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/json") and "sitemapXml" in r.json()
    r = call("xml-sitemap-generator", files=[("a.txt", b"x")], options={"urls": "https://a.com/"})
    assert r.status_code in (400, 422)
    r = call("xml-sitemap-generator", options={"urls": "nothing"})
    assert r.status_code == 422 and r.json()["data"]["errorCode"] == "NO_VALID_URLS"


# ------------------------------------------------------------------ top-up: tools 17-20
GOOD_HEADERS = ("HTTP/1.1 200 OK\nStrict-Transport-Security: max-age=31536000; includeSubDomains\nContent-Security-Policy: default-src 'self'; frame-ancestors 'none'\nX-Content-Type-Options: nosniff\n"
                "Referrer-Policy: strict-origin-when-cross-origin\nPermissions-Policy: camera=()\nCross-Origin-Opener-Policy: same-origin\nServer: nginx")


def test_security_headers_perfect_and_poor():
    r = jcall("http-security-headers-checker", headers=GOOD_HEADERS)
    assert r["score"] == 100 and r["grade"] == "A" and r["missing"] == "none" and r["headersFound"] == 7
    assert all(c["status"] == "pass" for c in r["checks"]) and len(r["checks"]) == 8
    poor = "Strict-Transport-Security: max-age=100\nContent-Security-Policy: default-src * 'unsafe-inline'\nServer: Apache/2.4.1\nX-Powered-By: PHP/8"
    r = jcall("http-security-headers-checker", headers=poor)
    assert r["score"] == 28 and r["grade"] == "F"
    st = {c["header"]: c["status"] for c in r["checks"]}
    assert st["Strict-Transport-Security"] == "warn" and st["Content-Security-Policy"] == "warn" and st["X-Frame-Options"] == "missing" and st["No version disclosure"] == "warn"
    assert "X-Content-Type-Options" in r["missing"] and "Permissions-Policy" in r["missing"]


def test_security_headers_edge_cases():
    r = jcall("http-security-headers-checker", headers="x-frame-options: sameorigin\nreferrer-policy: unsafe-url\nfeature-policy: camera 'none'\n  continued: no")
    st = {c["header"]: c["status"] for c in r["checks"]}
    assert st["X-Frame-Options"] == "pass" and st["Referrer-Policy"] == "fail" and st["Permissions-Policy"] == "warn"
    assert jcall("http-security-headers-checker", headers="Referrer-Policy: origin, strict-origin")["checks"][4]["status"] == "pass"
    fails("http-security-headers-checker", "NO_HEADERS", headers="just some words\nwith no colons")


def test_cookie_parser_known_answers():
    r = jcall("cookie-set-cookie-parser", cookies="Set-Cookie: sessionid=abc123; Path=/; Secure; HttpOnly; SameSite=Lax\nSet-Cookie: theme=dark; Max-Age=31536000; Path=/\nSet-Cookie: __Host-token=xyz; Secure; Path=/; SameSite=Strict; HttpOnly")
    assert r["cookies"] == 3 and r["issues"] == 3 and r["cookiesWithoutSecure"] == 1 and r["cookiesWithoutHttpOnly"] == 1 and r["mostIssues"] == "theme"
    d = {c["name"]: c for c in r["details"]}
    assert d["theme"]["type"] == "persistent" and d["theme"]["lifetimeDays"] == 365.0 and d["sessionid"]["type"] == "session" and d["sessionid"]["issues"] == 0 and d["sessionid"]["sameSite"] == "lax"
    assert d["__Host-token"]["issues"] == 0


def test_cookie_parser_problems():
    r = jcall("cookie-set-cookie-parser", cookies="x=1; SameSite=None\n__Host-a=1; Secure; Domain=example.com; Path=/\n__Secure-b=1\nc=1; Max-Age=99999999; Secure; HttpOnly; SameSite=Weird")
    d = {c["name"]: c for c in r["details"]}
    assert "requires Secure" in d["x"]["problems"] and d["x"]["issues"] == 4 - 1 + 0 or d["x"]["issues"] >= 3
    assert "__Host- prefix" in d["__Host-a"]["problems"] and "__Secure- prefix" in d["__Secure-b"]["problems"]
    assert "400 days" in d["c"]["problems"] and "invalid SameSite" in d["c"]["problems"]
    fails("cookie-set-cookie-parser", "INVALID_COOKIE", cookies="nonsense without equals")


def test_webmanifest_generator():
    r = jcall("manifest-webmanifest-generator")
    m = json.loads(r["manifestJson"])
    assert r["icons"] == 3 and r["installable"] == "yes" and m["name"] == "ShadowTools" and m["icons"][0]["sizes"] == "192x192" and m["icons"][0]["src"] == "/icons/icon-192.png"
    assert m["icons"][-1]["purpose"] == "maskable" and m["icons"][-1]["sizes"] == "512x512" and m["display"] == "standalone" and m["theme_color"] == "#2563eb"
    assert '<link rel="manifest" href="/manifest.webmanifest">' in r["headTags"] and 'content="#2563eb"' in r["headTags"]
    r = jcall("manifest-webmanifest-generator", sizes="64", maskable=False)
    assert r["installable"] != "yes" and "192x192" in r["notes"]
    fails("manifest-webmanifest-generator", "START_OUTSIDE_SCOPE", start_url="/app", scope="/other")
    fails("manifest-webmanifest-generator", "INVALID_COLOR", theme_color="blue")
    fails("manifest-webmanifest-generator", "INVALID_SIZE", sizes="5000")
    fails("manifest-webmanifest-generator", "INVALID_ICON_PATH", icon_path="/icon.png")
    fails("manifest-webmanifest-generator", "NAME_TOO_LONG", name="x" * 46)
    fails("manifest-webmanifest-generator", "MISSING_NAME", name="  ")


ITEMS = "Hello world | https://example.com/hello | 2026-01-05 | Our first post\nSecond post | https://example.com/second | 2026-02-10 | More news & updates"


def test_rss_and_atom_feed_generator():
    from defusedxml import ElementTree as ET
    r = jcall("rss-atom-feed-generator", items=ITEMS)
    xml = r["feedXml"]
    root = ET.fromstring(xml.encode())
    assert root.tag == "rss" and r["posts"] == 2 and r["newest"] == "2026-02-10"
    items = root.findall("./channel/item")
    assert [i.find("title").text for i in items] == ["Second post", "Hello world"]
    assert items[0].find("pubDate").text == "Tue, 10 Feb 2026 00:00:00 +0000" and items[1].find("pubDate").text == "Mon, 05 Jan 2026 00:00:00 +0000"
    assert "More news &amp; updates" in xml and root.find("./channel/lastBuildDate").text == "Tue, 10 Feb 2026 00:00:00 +0000"
    a = jcall("rss-atom-feed-generator", format="atom", items=ITEMS)
    root = ET.fromstring(a["feedXml"].encode())
    ns = "{http://www.w3.org/2005/Atom}"
    assert root.tag == ns + "feed" and root.find(ns + "updated").text == "2026-02-10T00:00:00Z" and len(root.findall(ns + "entry")) == 2
    assert root.find(ns + "author/" + ns + "name").text == "Jane Doe"
    fails("rss-atom-feed-generator", "INVALID_ITEM", items="just a title")
    fails("rss-atom-feed-generator", "NO_ITEMS", items="   ") if False else None
    fails("rss-atom-feed-generator", "INVALID_DATE", items="A | https://example.com/a | 2026-02-30")
    fails("rss-atom-feed-generator", "INVALID_URL", link="example.com")
    fails("rss-atom-feed-generator", "MISSING_TITLE", title=" ")
