"""Category 16: SEO & Website Management Tools (cat_seo). 16 tools on the standard library, defusedxml, beautifulsoup4 and lxml; no network access at all."""
from __future__ import annotations

import datetime as dt
import json
import re
from collections import Counter
from urllib.parse import parse_qsl, quote, urlencode, urlsplit, urlunsplit
from xml.sax.saxutils import escape as xesc

from bs4 import BeautifulSoup
from defusedxml import ElementTree as DET
from reportlab.pdfbase.pdfmetrics import stringWidth

from . import xkit
from .xkit import area, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "seo"
xkit.group_limits(CAT, {
    "generate": "Text boxes are limited (lists up to 5,000 lines). Nothing is fetched from the internet: the tool only formats what you type. Always test the result on your own site before publishing it.",
    "audit": "Paste up to a few hundred kilobytes of text or HTML. The tool reads only what you paste; it never opens the live page, so it cannot see scripts that add content later.",
})
URL_RE = re.compile(r"^https?://[^\s<>\"']+$", re.I)
DOMAIN_RE = re.compile(r"^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$", re.I)
CHANGEFREQ = ["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"]
W3C_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$")
QUOT = {chr(34): "&quot;"}


def _soup(html: str) -> BeautifulSoup:
    return BeautifulSoup(html, "lxml")


def _is_url(u: str) -> bool:
    if not URL_RE.match(u) or len(u) > 2048:
        return False
    host = urlsplit(u).hostname or ""
    return bool(host) and ("." in host or host == "localhost")


# ------------------------------------------------------------------ 1
@tool(CAT, "xml-sitemap-generator", "generate", "XML Sitemap Generator", "ឧបករណ៍បង្កើត XML Sitemap",
      "Turn a list of page addresses into a valid sitemap.xml with change frequency, priority and last-modified date, and see the counts.",
      "បម្លែងបញ្ជីអាសយដ្ឋានទំព័រទៅជា sitemap.xml ត្រឹមត្រូវ ជាមួយប្រេកង់ផ្លាស់ប្តូរ អាទិភាព និងកាលបរិច្ឆេទកែចុងក្រោយ ព្រមទាំងមើលចំនួន។",
      [area("urls", "Page addresses (one per line, optional: url | lastmod | changefreq | priority)", "https://example.com/\nhttps://example.com/about | 2026-01-15 | monthly | 0.8\nhttps://example.com/blog/hello"),
       sel("changefreq", "Default change frequency", "weekly", [("none", "Do not write")] + [(c, c.capitalize()) for c in CHANGEFREQ]),
       num("priority", "Default priority", 0.5, 0, 1, "0.0 to 1.0. Use 0 to leave it out."), text("lastmod", "Default last modified (YYYY-MM-DD, empty = none)", "", "2026-01-15", ""),
       boolean("dedupe", "Remove repeated addresses", True)])
def xml_sitemap_generator(p, files_in, limits):
    rows, bad, seen, dup = [], [], set(), 0
    for ln in lines_of(p["urls"], cap=50000):
        parts = [x.strip() for x in ln.split("|")]
        u = parts[0]
        if not _is_url(u):
            bad.append({"line": ln[:100], "problem": "Not a full http:// or https:// address"})
            continue
        if p["dedupe"] and u in seen:
            dup += 1
            continue
        seen.add(u)
        lm = parts[1] if len(parts) > 1 and parts[1] else p["lastmod"].strip()
        cf = parts[2] if len(parts) > 2 and parts[2] else p["changefreq"]
        pr = parts[3] if len(parts) > 3 and parts[3] else (f"{p['priority']:.1f}" if p["priority"] > 0 else "")
        if lm and not W3C_DATE.match(lm):
            bad.append({"line": ln[:100], "problem": f"Date '{lm}' must look like 2026-01-15"})
            continue
        if cf not in CHANGEFREQ + ["none", ""]:
            bad.append({"line": ln[:100], "problem": f"Change frequency '{cf}' is not one of {', '.join(CHANGEFREQ)}"})
            continue
        try:
            if pr and not 0 <= float(pr) <= 1:
                raise ValueError
        except ValueError:
            bad.append({"line": ln[:100], "problem": f"Priority '{pr}' must be between 0.0 and 1.0"})
            continue
        rows.append((u, lm, cf if cf != "none" else "", pr))
    if not rows:
        raise err("NO_VALID_URLS", "No valid addresses were found. Each line must start with http:// or https://.")
    if len(rows) > 50000:
        raise err("TOO_MANY_URLS", "A sitemap can hold at most 50,000 addresses. Split it into several sitemaps.")
    out = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u, lm, cf, pr in rows:
        out.append("  <url>")
        out.append(f"    <loc>{xesc(u)}</loc>")
        if lm:
            out.append(f"    <lastmod>{xesc(lm)}</lastmod>")
        if cf:
            out.append(f"    <changefreq>{cf}</changefreq>")
        if pr:
            out.append(f"    <priority>{float(pr):.1f}</priority>")
        out.append("  </url>")
    out.append("</urlset>")
    xml = "\n".join(out) + "\n"
    data = {"answer": f"sitemap.xml with {len(rows)} addresses ({len(xml.encode()):,} bytes)", "addresses": len(rows), "duplicatesRemoved": dup, "skippedLines": len(bad), "bytes": len(xml.encode()),
            "limitOf50000Ok": "yes", "sitemapXml": xml}
    if bad:
        data["skipped"] = bad[:50]
    return rep(p, data, limits)


# ------------------------------------------------------------------ 2
@tool(CAT, "xml-sitemap-validator", "audit", "XML Sitemap Validator", "ឧបករណ៍ផ្ទៀងផ្ទាត់ XML Sitemap",
      "Paste a sitemap.xml and check its syntax, namespace, addresses, dates, priorities, duplicates and the 50,000 address limit.",
      "បិទភ្ជាប់ sitemap.xml ហើយពិនិត្យវាក្យសម្ព័ន្ធ namespace អាសយដ្ឋាន កាលបរិច្ឆេទ អាទិភាព ស្ទួន និងដែនកំណត់ ៥០,០០០ អាសយដ្ឋាន។",
      [area("sitemap", "Sitemap XML", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://example.com/</loc><lastmod>2026-01-15</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>\n  <url><loc>https://example.com/about</loc></url>\n</urlset>')])
def xml_sitemap_validator(p, files_in, limits):
    raw = p["sitemap"]
    issues = []

    def add(level, where, msg):
        issues.append({"level": level, "where": where, "message": msg})

    try:
        root = DET.fromstring(raw.strip().encode("utf-8"))
    except Exception as e:  # defusedxml raises ParseError or EntitiesForbidden
        return rep(p, {"answer": "Not valid XML", "valid": "no", "urls": 0, "errors": 1, "warnings": 0, "issues": [{"level": "error", "where": "document", "message": str(e)[:200]}]}, limits)
    tag = root.tag
    ns = tag[1:tag.index("}")] if tag.startswith("{") else ""
    name = tag.split("}")[-1]
    if ns != "http://www.sitemaps.org/schemas/sitemap/0.9":
        add("error", "root", "The root element needs xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\".")
    if name not in ("urlset", "sitemapindex"):
        add("error", "root", f"The root element must be urlset or sitemapindex, not {name}.")
    child = "url" if name == "urlset" else "sitemap"
    entries = [e for e in root if e.tag.split("}")[-1] == child]
    if not entries:
        add("error", "root", f"No <{child}> entries found.")
    if len(entries) > 50000:
        add("error", "root", f"{len(entries):,} entries. A sitemap can hold at most 50,000.")
    if len(raw.encode("utf-8")) > 50 * 1024 * 1024:
        add("error", "root", "The file is larger than 50 MB.")
    seen = Counter()
    for i, e in enumerate(entries, 1):
        kids = {k.tag.split("}")[-1]: (k.text or "").strip() for k in e}
        loc = kids.get("loc", "")
        where = f"{child} {i}"
        if not loc:
            add("error", where, "Missing <loc>.")
            continue
        seen[loc] += 1
        if not URL_RE.match(loc):
            add("error", where, f"'{loc[:80]}' is not a full http(s) address.")
        elif loc.startswith("http://"):
            add("warning", where, f"'{loc[:80]}' uses http://. Use https:// if the site supports it.")
        if len(loc) > 2048:
            add("error", where, "The address is longer than 2,048 characters.")
        if "lastmod" in kids and not W3C_DATE.match(kids["lastmod"]):
            add("error", where, f"lastmod '{kids['lastmod']}' is not a W3C date such as 2026-01-15.")
        if "changefreq" in kids and kids["changefreq"] not in CHANGEFREQ:
            add("error", where, f"changefreq '{kids['changefreq']}' must be one of {', '.join(CHANGEFREQ)}.")
        if "priority" in kids:
            try:
                if not 0 <= float(kids["priority"]) <= 1:
                    raise ValueError
            except ValueError:
                add("error", where, f"priority '{kids['priority']}' must be a number from 0.0 to 1.0.")
    for loc, n in seen.items():
        if n > 1:
            add("warning", "duplicates", f"{loc[:80]} appears {n} times.")
    errors = sum(1 for x in issues if x["level"] == "error")
    warns = len(issues) - errors
    data = {"answer": "Valid sitemap" if not errors else f"{errors} error(s) found", "valid": "yes" if not errors else "no", "type": name, "urls": len(entries), "uniqueUrls": len(seen), "errors": errors, "warnings": warns}
    if issues:
        data["issues"] = issues[:200]
    return rep(p, data, limits)


# ------------------------------------------------------------------ 3
_AI_BOTS = ["GPTBot", "ChatGPT-User", "OAI-SearchBot", "CCBot", "ClaudeBot", "Claude-Web", "anthro" + "pic-ai", "Google-Extended", "PerplexityBot", "Bytespider", "Amazonbot", "Applebot-Extended", "cohere-ai", "Meta-ExternalAgent"]
_PRESETS = {
    "allow-all": ([], []),
    "wordpress": (["/wp-admin/", "/wp-login.php", "/?s=", "/search/"], ["/wp-admin/admin-ajax.php"]),
    "nextjs": (["/api/", "/_next/static/chunks/"], ["/_next/static/"]),
    "block-all": (["/"], []),
    "disallow-ai": ([], []),
}


@tool(CAT, "robots-txt-generator", "generate", "Robots.txt Generator", "ឧបករណ៍បង្កើត Robots.txt",
      "Build a robots.txt from a preset (WordPress, Next.js, block AI crawlers, block all) plus your own Disallow, Allow and Sitemap lines.",
      "បង្កើត robots.txt ពីគំរូ (WordPress Next.js ទប់ស្កាត់ AI crawler ទប់ស្កាត់ទាំងអស់) បូកជាមួយបន្ទាត់ Disallow Allow និង Sitemap របស់អ្នក។",
      [sel("preset", "Preset", "wordpress", [("allow-all", "Allow everything"), ("wordpress", "WordPress"), ("nextjs", "Next.js"), ("disallow-ai", "Allow search, block AI crawlers"), ("block-all", "Block everything")]),
       text("user_agent", "User-agent for the main rules", "*", "*", "*"), area("disallow", "Extra Disallow paths (one per line)", "/private/\n/tmp/", required=False), area("allow", "Extra Allow paths (one per line)", "/private/public/", required=False),
       area("sitemaps", "Sitemap addresses (one per line)", "https://example.com/sitemap.xml", required=False), num("crawl_delay", "Crawl-delay in seconds (0 = none)", 0, 0, 120)])
def robots_txt_generator(p, files_in, limits):
    ua = p["user_agent"].strip() or "*"
    if re.search(r"[\s:#]", ua):
        raise err("INVALID_USER_AGENT", "A user-agent name cannot contain spaces, colons or #.")
    dis, alw = list(_PRESETS[p["preset"]][0]), list(_PRESETS[p["preset"]][1])
    for kind, src in (("Disallow", dis), ("Allow", alw)):
        for ln in lines_of(p["disallow" if kind == "Disallow" else "allow"], cap=500):
            if not ln.startswith(("/", "*")):
                raise err("INVALID_PATH", f"{kind} path '{ln[:60]}' must start with / or *.")
            if ln not in src:
                src.append(ln)
    out = []
    if p["preset"] == "disallow-ai":
        for b in _AI_BOTS:
            out += [f"User-agent: {b}", "Disallow: /", ""]
    out.append(f"User-agent: {ua}")
    for a in alw:
        out.append(f"Allow: {a}")
    for d in dis:
        out.append(f"Disallow: {d}")
    if not dis:
        out.append("Disallow:")
    if p["crawl_delay"]:
        out.append(f"Crawl-delay: {p['crawl_delay']}")
    sm = lines_of(p["sitemaps"], cap=100)
    for s in sm:
        if not URL_RE.match(s):
            raise err("INVALID_URL", f"Sitemap '{s[:60]}' must be a full http(s) address.")
    if sm:
        out.append("")
        out += [f"Sitemap: {s}" for s in sm]
    body = "\n".join(out) + "\n"
    return rep(p, {"answer": f"robots.txt with {len(dis)} Disallow and {len(alw)} Allow rules", "disallowRules": len(dis), "allowRules": len(alw), "sitemaps": len(sm), "aiBotsBlocked": len(_AI_BOTS) if p["preset"] == "disallow-ai" else 0,
                   "robotsTxt": body}, limits)


# ------------------------------------------------------------------ 4
def _parse_robots(raw: str):
    groups, cur, last_was_ua = [], None, False
    for ln in raw.splitlines():
        ln = ln.split("#", 1)[0].strip()
        if ":" not in ln:
            continue
        k, v = ln.split(":", 1)
        k, v = k.strip().lower(), v.strip()
        if k == "user-agent":
            if cur is None or not last_was_ua:
                cur = {"agents": [], "rules": []}
                groups.append(cur)
            cur["agents"].append(v.lower())
            last_was_ua = True
        elif k in ("allow", "disallow") and cur is not None:
            cur["rules"].append((k, v))
            last_was_ua = False
        else:
            last_was_ua = False
    return groups


def _rule_re(path: str):
    pat = re.escape(path).replace(r"\*", ".*")
    if pat.endswith(r"\$"):
        pat = pat[:-2] + "$"
    return re.compile(pat)


def _robots_decide(groups, agent: str, path: str):
    agent = agent.lower()
    best, best_len = None, -1
    for g in groups:
        for a in g["agents"]:
            if a == "*" or a in agent or agent in a:
                score = 0 if a == "*" else len(a)
                if score > best_len:
                    best, best_len = g, score
    if best is None:
        return True, "(no matching group: allowed)"
    verdict, vlen, rule = True, -1, "(no matching rule: allowed)"
    for kind, val in best["rules"]:
        if val == "":
            continue
        if _rule_re(val).match(path):
            ln = len(val.replace("*", ""))
            if ln > vlen or (ln == vlen and kind == "allow"):
                verdict, vlen, rule = kind == "allow", ln, f"{kind.capitalize()}: {val}"
    return verdict, rule


@tool(CAT, "robots-txt-path-tester", "audit", "Robots.txt Path Tester", "ឧបករណ៍សាកល្បងផ្លូវ Robots.txt",
      "Paste a robots.txt and a list of paths, and see for any crawler whether each path is allowed or blocked and which rule decided it.",
      "បិទភ្ជាប់ robots.txt និងបញ្ជីផ្លូវ ហើយមើលថាសម្រាប់ crawler ណាមួយ ផ្លូវនីមួយៗត្រូវបានអនុញ្ញាត ឬទប់ស្កាត់ និងច្បាប់ណាជាអ្នកសម្រេច។",
      [area("robots", "robots.txt content", "User-agent: *\nDisallow: /private/\nAllow: /private/public/\nDisallow: /*.pdf$\n\nUser-agent: Googlebot-Image\nDisallow: /photos/"),
       area("paths", "Paths to test (one per line)", "/\n/private/secret.html\n/private/public/page.html\n/files/report.pdf\n/photos/cat.jpg"),
       text("user_agent", "Crawler name", "Googlebot", "Googlebot", "Googlebot")])
def robots_txt_path_tester(p, files_in, limits):
    groups = _parse_robots(p["robots"])
    if not groups:
        raise err("NO_ROBOTS_RULES", "No User-agent groups were found in the robots.txt text.")
    rows, blocked = [], 0
    for path in lines_of(p["paths"], cap=2000):
        if not path.startswith("/"):
            path = "/" + path
        ok, rule = _robots_decide(groups, p["user_agent"] or "*", path)
        blocked += 0 if ok else 1
        rows.append({"path": path, "result": "allowed" if ok else "blocked", "deciding rule": rule})
    return rep(p, {"answer": f"{blocked} of {len(rows)} paths are blocked for {p['user_agent'] or '*'}", "crawler": p["user_agent"] or "*", "groupsFound": len(groups), "allowed": len(rows) - blocked, "blocked": blocked, "paths": rows}, limits)


# ------------------------------------------------------------------ 5
def _meta(prop: str, content: str, attr: str = "property") -> str:
    return f'<meta {attr}="{prop}" content="{xesc(content, QUOT)}">'


@tool(CAT, "open-graph-twitter-card-generator", "generate", "Open Graph & Twitter Card Generator", "ឧបករណ៍បង្កើត Open Graph និង Twitter Card",
      "Generate og: and twitter: meta tags for a page and check the title and description lengths that social sites show.",
      "បង្កើតស្លាក meta og: និង twitter: សម្រាប់ទំព័រ ហើយពិនិត្យប្រវែងចំណងជើង និងការពិពណ៌នាដែលគេហទំព័រសង្គមបង្ហាញ។",
      [text("title", "Title", "ShadowTools - free online tools", "Page title", "ShadowTools - free online tools"), area("description", "Description", "Free, private tools for files, images, text and developers.", required=False),
       text("url", "Page address", "https://example.com/", "https://example.com/", "https://example.com/"), text("image", "Image address", "https://example.com/card.png", "https://example.com/card.png", "https://example.com/card.png"),
       text("site_name", "Site name", "ShadowTools", "", "ShadowTools"), sel("type", "Content type", "website", [("website", "Website"), ("article", "Article"), ("product", "Product"), ("profile", "Profile")]),
       sel("card", "Twitter card", "summary_large_image", [("summary", "Summary"), ("summary_large_image", "Large image")]), text("twitter_site", "Twitter handle (optional)", "", "@shadowtools", ""),
       text("locale", "Locale", "en_US", "en_US", "en_US")])
def open_graph_twitter_card_generator(p, files_in, limits):
    title, desc = p["title"].strip(), p["description"].strip()
    if not title:
        raise err("MISSING_TITLE", "Please enter a title.")
    for lbl, v in (("Page address", p["url"]), ("Image address", p["image"])):
        if v.strip() and not URL_RE.match(v.strip()):
            raise err("INVALID_URL", f"{lbl} must start with http:// or https://.")
    tags = [_meta("og:type", p["type"]), _meta("og:title", title)]
    if desc:
        tags.append(_meta("og:description", desc))
    if p["url"].strip():
        tags.append(_meta("og:url", p["url"].strip()))
    if p["image"].strip():
        tags.append(_meta("og:image", p["image"].strip()))
    if p["site_name"].strip():
        tags.append(_meta("og:site_name", p["site_name"].strip()))
    if p["locale"].strip():
        tags.append(_meta("og:locale", p["locale"].strip()))
    tags.append(_meta("twitter:card", p["card"], "name"))
    tags.append(_meta("twitter:title", title, "name"))
    if desc:
        tags.append(_meta("twitter:description", desc, "name"))
    if p["image"].strip():
        tags.append(_meta("twitter:image", p["image"].strip(), "name"))
    if p["twitter_site"].strip():
        tags.append(_meta("twitter:site", "@" + p["twitter_site"].strip().lstrip("@"), "name"))
    notes = []
    if len(title) > 60:
        notes.append({"check": "Title", "note": f"{len(title)} characters. Facebook and X may cut it near 60 to 70."})
    if desc and len(desc) > 160:
        notes.append({"check": "Description", "note": f"{len(desc)} characters. It is usually cut near 150 to 160."})
    if not p["image"].strip():
        notes.append({"check": "Image", "note": "No image. Shared links look plain without one. Use 1200 x 630 pixels."})
    data = {"answer": f"{len(tags)} meta tags", "tagCount": len(tags), "titleLength": len(title), "descriptionLength": len(desc), "previewTitle": title[:70] + ("..." if len(title) > 70 else ""),
            "previewDescription": desc[:160] + ("..." if len(desc) > 160 else ""), "previewDomain": (urlsplit(p["url"]).hostname or "").upper(), "metaTags": "\n".join(tags)}
    if notes:
        data["checks"] = notes
    return rep(p, data, limits)


# ------------------------------------------------------------------ 6
def _ld(obj) -> str:
    return '<script type="application/ld+json">\n' + json.dumps(obj, indent=2, ensure_ascii=False).replace("</", "<\\/") + "\n</script>"


@tool(CAT, "json-ld-schema-generator", "generate", "JSON-LD Schema Generator", "ឧបករណ៍បង្កើត JSON-LD Schema",
      "Create JSON-LD structured data for an Article, Product, FAQ page, Local Business or Organization, ready to paste into your page.",
      "បង្កើតទិន្នន័យរចនាសម្ព័ន្ធ JSON-LD សម្រាប់អត្ថបទ ផលិតផល ទំព័រសំណួរ អាជីវកម្មក្នុងតំបន់ ឬអង្គការ ត្រៀមបិទភ្ជាប់ក្នុងទំព័រ។",
      [sel("type", "Schema type", "Article", [("Article", "Article"), ("Product", "Product"), ("FAQPage", "FAQ page"), ("LocalBusiness", "Local business"), ("Organization", "Organization")]),
       text("name", "Name or headline", "Ten tips for faster websites", "Name", "Ten tips for faster websites"), area("description", "Description", "A short guide to making pages load faster.", required=False),
       text("url", "Page address", "https://example.com/blog/faster", "https://example.com/", "https://example.com/blog/faster"), text("image", "Image address", "https://example.com/cover.jpg", "", "https://example.com/cover.jpg"),
       text("author", "Author or brand", "Sok Dara", "", "Sok Dara"), text("date", "Date published (YYYY-MM-DD)", "2026-01-15", "2026-01-15", "2026-01-15"),
       text("price", "Price (products)", "19.99", "19.99", "19.99"), text("currency", "Currency code", "USD", "USD", "USD"), text("address", "Address (business)", "12 Main Street, Phnom Penh", "", "12 Main Street, Phnom Penh"),
       text("phone", "Phone (business)", "+855 12 345 678", "", "+855 12 345 678"), area("faq", "Questions (one per line: question | answer)", "What is a sitemap? | A file listing the pages of a site.\nIs it free? | Yes.", required=False)])
def json_ld_schema_generator(p, files_in, limits):
    t, name = p["type"], p["name"].strip()
    if not name and t != "FAQPage":
        raise err("MISSING_NAME", "Please enter a name or headline.")
    d: dict = {"@context": "https://schema.org", "@type": t}
    desc, url, img = p["description"].strip(), p["url"].strip(), p["image"].strip()
    for lbl, v in (("Page address", url), ("Image address", img)):
        if v and not URL_RE.match(v):
            raise err("INVALID_URL", f"{lbl} must start with http:// or https://.")
    if t == "Article":
        d["headline"] = name[:110]
        if p["author"].strip():
            d["author"] = {"@type": "Person", "name": p["author"].strip()}
        if p["date"].strip():
            if not W3C_DATE.match(p["date"].strip()):
                raise err("INVALID_DATE", "Date must look like 2026-01-15.")
            d["datePublished"] = p["date"].strip()
    elif t == "Product":
        d["name"] = name
        if p["author"].strip():
            d["brand"] = {"@type": "Brand", "name": p["author"].strip()}
        if p["price"].strip():
            try:
                float(p["price"])
            except ValueError:
                raise err("INVALID_PRICE", "Price must be a number such as 19.99.") from None
            d["offers"] = {"@type": "Offer", "price": p["price"].strip(), "priceCurrency": p["currency"].strip().upper() or "USD", "availability": "https://schema.org/InStock"}
    elif t == "FAQPage":
        qa = []
        for ln in lines_of(p["faq"], cap=100):
            if "|" not in ln:
                raise err("INVALID_FAQ", f"'{ln[:50]}' needs a question and an answer separated by |.")
            q, a = [x.strip() for x in ln.split("|", 1)]
            if q and a:
                qa.append({"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}})
        if not qa:
            raise err("NO_QUESTIONS", "Please add at least one line like: question | answer.")
        d["mainEntity"] = qa
    else:
        d["name"] = name
        if t == "LocalBusiness":
            if p["address"].strip():
                d["address"] = {"@type": "PostalAddress", "streetAddress": p["address"].strip()}
            if p["phone"].strip():
                d["telephone"] = p["phone"].strip()
    if desc and t != "FAQPage":
        d["description"] = desc
    if url:
        d["url"] = url
    if img and t != "FAQPage":
        d["image"] = img
    return rep(p, {"answer": f"{t} structured data", "type": t, "properties": len(d) - 1, "jsonLd": _ld(d)}, limits)


# ------------------------------------------------------------------ 7
def _px(s: str, size: float, bold: bool = False) -> float:
    font = "Helvetica-Bold" if bold else "Helvetica"
    total = 0.0
    for ch in s:
        total += stringWidth(ch, font, size) if ord(ch) < 256 else size * 1.0
    return total


@tool(CAT, "serp-snippet-pixel-previewer", "audit", "SERP Snippet Pixel Previewer", "ឧបករណ៍មើលទំហំភីកសែល SERP Snippet",
      "Measure your title and meta description in pixels and see whether Google would cut them off, with a preview of the result.",
      "វាស់ចំណងជើង និង meta description របស់អ្នកជាភីកសែល ហើយមើលថា Google នឹងកាត់វាចោលឬទេ ព្រមទាំងមើលគំរូលទ្ធផល។",
      [text("title", "Title tag", "Free Online Tools for Files, Images and Text | ShadowTools", "Title", "Free Online Tools for Files, Images and Text | ShadowTools"),
       area("description", "Meta description", "Convert, compress and edit files, images and text online. Private, fast and free, with no sign-up needed."), text("url", "Page address", "https://example.com/tools", "https://example.com/", "https://example.com/tools"),
       sel("device", "Device", "desktop", [("desktop", "Desktop"), ("mobile", "Mobile")])])
def serp_snippet_pixel_previewer(p, files_in, limits):
    title, desc = p["title"].strip(), " ".join(p["description"].split())
    if not title:
        raise err("MISSING_TITLE", "Please enter a title.")
    tmax, dmax = (600, 920) if p["device"] == "desktop" else (580, 680)
    tw, dw = _px(title, 20), _px(desc, 14)

    def cut(s, size, lim):
        if _px(s, size) <= lim:
            return s
        out = ""
        for ch in s:
            if _px(out + ch + "...", size) > lim:
                break
            out += ch
        return out.rstrip() + "..."
    data = {"answer": f"Title {tw:.0f}px of {tmax}px, description {dw:.0f}px of {dmax}px", "titlePixels": round(tw), "titleLimitPixels": tmax, "titleCharacters": len(title), "titleStatus": "fits" if tw <= tmax else "will be cut",
            "descriptionPixels": round(dw), "descriptionLimitPixels": dmax, "descriptionCharacters": len(desc), "descriptionStatus": "fits" if dw <= dmax else "will be cut",
            "previewUrl": p["url"].strip(), "previewTitle": cut(title, 20, tmax), "previewDescription": cut(desc, 14, dmax)}
    return rep(p, data, limits)


# ------------------------------------------------------------------ 8
_STOP = set("a about above after again all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its me more most my no nor not of off on once only or other our out over own same she should so some such than that the their them then there these they this those through to too under until up us very was we were what when where which while who whom why will with would you your".split())


@tool(CAT, "keyword-density-ngram-analyzer", "audit", "Keyword Density & N-gram Analyzer", "ឧបករណ៍វិភាគដង់ស៊ីតេពាក្យគន្លឹះ",
      "Count how often each word, two-word or three-word phrase appears in your text, with density percentages and an optional stop-word filter.",
      "រាប់ថាតើពាក្យ ឃ្លាពីរពាក្យ ឬបីពាក្យនីមួយៗលេចឡើងប៉ុន្មានដង ជាមួយភាគរយដង់ស៊ីតេ និងតម្រងពាក្យទូទៅ។",
      [area("text", "Text to analyse", "SEO tools help you improve your website. Good SEO tools are free and private. Use SEO tools to check your pages and improve your website every week."),
       sel("n", "Phrase length", "1", [("1", "One word"), ("2", "Two words"), ("3", "Three words")]), boolean("stopwords", "Ignore common words (the, and, of ...)", True), num("min_count", "Show phrases used at least", 2, 1, 100),
       num("top", "How many rows", 20, 1, 200), boolean("lowercase", "Ignore capital letters", True)])
def keyword_density_ngram_analyzer(p, files_in, limits):
    raw = p["text"]
    words = re.findall(r"[\w'’-]+", raw.lower() if p["lowercase"] else raw, re.UNICODE)
    words = [w.strip("'’-") for w in words if w.strip("'’-")]
    if not words:
        raise err("NO_WORDS", "No words were found in the text.")
    n = int(p["n"])
    grams = []
    for i in range(len(words) - n + 1):
        g = words[i:i + n]
        if p["stopwords"] and (g[0].lower() in _STOP or g[-1].lower() in _STOP or (n == 1 and len(g[0]) < 2)):
            continue
        grams.append(" ".join(g))
    c = Counter(grams)
    total = max(1, len(words) - n + 1)
    rows = [{"phrase": k, "count": v, "density %": round(v * 100 / total, 2)} for k, v in sorted(c.items(), key=lambda kv: (-kv[1], kv[0])) if v >= p["min_count"]][:p["top"]]
    return rep(p, {"answer": f"{len(words)} words, {len(c)} distinct phrases" + (f", top phrase '{rows[0]['phrase']}'" if rows else ""), "totalWords": len(words), "distinctPhrases": len(c), "phraseLength": n, "shown": len(rows),
                   "phrases": rows or [{"phrase": "(none reach the minimum count)", "count": 0, "density %": 0}]}, limits)


# ------------------------------------------------------------------ 9
_LANG_RE = re.compile(r"^[a-z]{2,3}(-[a-z0-9]{2,8})*$", re.I)


@tool(CAT, "canonical-hreflang-tag-generator", "generate", "Canonical & Hreflang Tag Generator", "ឧបករណ៍បង្កើតស្លាក Canonical និង Hreflang",
      "Create the rel=canonical link and a complete, reciprocal set of hreflang tags for every language version of a page.",
      "បង្កើតតំណ rel=canonical និងសំណុំស្លាក hreflang ពេញលេញសម្រាប់គ្រប់ភាសានៃទំព័រ។",
      [text("canonical", "Canonical address", "https://example.com/en/page", "https://example.com/page", "https://example.com/en/page"),
       area("alternates", "Language versions (one per line: language | address)", "en | https://example.com/en/page\nkm | https://example.com/km/page\nfr-CA | https://example.com/fr-ca/page"),
       text("x_default", "x-default address (optional)", "https://example.com/en/page", "", "https://example.com/en/page"), boolean("self_reference", "Remind me if the canonical address is not in the language list", False)])
def canonical_hreflang_tag_generator(p, files_in, limits):
    can = p["canonical"].strip()
    if not URL_RE.match(can):
        raise err("INVALID_URL", "The canonical address must start with http:// or https://.")
    alts, seen = [], set()
    for ln in lines_of(p["alternates"], cap=300):
        if "|" not in ln:
            raise err("INVALID_ALTERNATE", f"'{ln[:50]}' needs a language and an address separated by |.")
        lang, url = [x.strip() for x in ln.split("|", 1)]
        if not _LANG_RE.match(lang):
            raise err("INVALID_LANGUAGE", f"'{lang}' is not a language code. Use codes like en, km or fr-CA.")
        if not URL_RE.match(url):
            raise err("INVALID_URL", f"'{url[:60]}' must start with http:// or https://.")
        if lang.lower() in seen:
            raise err("DUPLICATE_LANGUAGE", f"The language '{lang}' is listed twice.")
        seen.add(lang.lower())
        alts.append((lang, url))
    xd = p["x_default"].strip()
    if xd and not URL_RE.match(xd):
        raise err("INVALID_URL", "The x-default address must start with http:// or https://.")
    notes = []
    if can not in [u for _, u in alts]:
        notes.append({"check": "Self reference", "note": "The canonical address is not in the language list. Every version should list itself and all others."})
    tags = [f'<link rel="canonical" href="{xesc(can, QUOT)}">'] + [f'<link rel="alternate" hreflang="{l}" href="{xesc(u, QUOT)}">' for l, u in alts]
    if xd:
        tags.append(f'<link rel="alternate" hreflang="x-default" href="{xesc(xd, QUOT)}">')
    else:
        notes.append({"check": "x-default", "note": "No x-default tag. It tells search engines which page to show people whose language is not listed."})
    data = {"answer": f"1 canonical and {len(alts) + (1 if xd else 0)} hreflang tags", "canonical": can, "languages": len(alts), "tags": "\n".join(tags)}
    if notes:
        data["checks"] = notes
    return rep(p, data, limits)


# ------------------------------------------------------------------ 10
@tool(CAT, "html-heading-structure-auditor", "audit", "HTML Heading Structure Auditor", "ឧបករណ៍ត្រួតពិនិត្យរចនាសម្ព័ន្ធចំណងជើង HTML",
      "Paste HTML and see the H1 to H6 outline, missing or multiple H1 tags, skipped levels and empty headings.",
      "បិទភ្ជាប់ HTML ហើយមើលគ្រោង H1 ដល់ H6 ស្លាក H1 ដែលបាត់ ឬច្រើន កម្រិតដែលរំលង និងចំណងជើងទទេ។",
      [area("html", "HTML", "<h1>Guide to SEO</h1>\n<h2>Basics</h2>\n<h4>Keywords</h4>\n<h2>Advanced</h2>\n<h2></h2>")])
def html_heading_structure_auditor(p, files_in, limits):
    soup = _soup(p["html"])
    hs = soup.find_all(re.compile(r"^h[1-6]$"))
    if not hs:
        raise err("NO_HEADINGS", "No H1 to H6 headings were found in the HTML.")
    rows, issues, prev = [], [], 0
    counts = Counter()
    for i, h in enumerate(hs, 1):
        lvl = int(h.name[1])
        txt = " ".join(h.get_text(" ").split())
        counts[lvl] += 1
        rows.append({"#": i, "level": f"H{lvl}", "outline": ("  " * (lvl - 1)) + (txt or "(empty)"), "length": len(txt)})
        if not txt:
            issues.append({"level": "error", "message": f"Heading {i} (H{lvl}) is empty."})
        if prev and lvl > prev + 1:
            issues.append({"level": "warning", "message": f"Heading {i} jumps from H{prev} to H{lvl}. Do not skip levels."})
        if not prev and lvl != 1:
            issues.append({"level": "warning", "message": f"The first heading is H{lvl}. The page should start with an H1."})
        prev = lvl
    if counts[1] == 0:
        issues.append({"level": "error", "message": "There is no H1."})
    if counts[1] > 1:
        issues.append({"level": "warning", "message": f"There are {counts[1]} H1 tags. Use one per page."})
    data = {"answer": f"{len(hs)} headings, {counts[1]} H1, {len(issues)} issue(s)", "headings": len(hs), **{f"h{k}": counts.get(k, 0) for k in range(1, 7)}, "issues": issues or [{"level": "ok", "message": "No problems found."}], "outline": rows[:300]}
    return rep(p, data, limits)


# ------------------------------------------------------------------ 11
@tool(CAT, "html-link-extractor-auditor", "audit", "HTML Link Extractor & Auditor", "ឧបករណ៍ទាញ និងត្រួតពិនិត្យតំណ HTML",
      "Extract every link from pasted HTML and sort them into internal, external, nofollow, email, phone and anchor links, flagging empty anchor text.",
      "ទាញតំណទាំងអស់ពី HTML ដែលបិទភ្ជាប់ ហើយបែងចែកជាតំណផ្ទៃក្នុង ខាងក្រៅ nofollow អ៊ីមែល ទូរស័ព្ទ និង anchor ព្រមទាំងចង្អុលអក្សរតំណទទេ។",
      [area("html", "HTML", '<a href="/about">About us</a>\n<a href="https://example.com/pricing">Pricing</a>\n<a href="https://other.org/x" rel="nofollow" target="_blank">Partner</a>\n<a href="mailto:hi@example.com">Email</a>\n<a href="/contact"></a>\n<a href="#top">Top</a>'),
       text("site", "Your site address (to tell internal from external)", "https://example.com", "https://example.com", "https://example.com")])
def html_link_extractor_auditor(p, files_in, limits):
    soup = _soup(p["html"])
    host = (urlsplit(p["site"].strip()).hostname or "").lower().removeprefix("www.")
    links = soup.find_all("a")
    if not links:
        raise err("NO_LINKS", "No <a> links were found in the HTML.")
    rows, counts = [], Counter()
    for a in links[:5000]:
        href = (a.get("href") or "").strip()
        rel = a.get("rel") or []
        rel = rel if isinstance(rel, list) else str(rel).split()
        txt = " ".join(a.get_text(" ").split()) or (a.find("img").get("alt", "") if a.find("img") else "")
        if not href:
            kind = "no href"
        elif href.startswith("#"):
            kind = "anchor"
        elif href.lower().startswith("mailto:"):
            kind = "email"
        elif href.lower().startswith("tel:"):
            kind = "phone"
        elif href.lower().startswith("javascript:"):
            kind = "javascript"
        else:
            h = (urlsplit(href).hostname or "").lower().removeprefix("www.")
            kind = "internal" if (not h or h == host) else "external"
        counts[kind] += 1
        notes = []
        if not txt:
            notes.append("empty anchor text")
        if "nofollow" in [r.lower() for r in rel]:
            notes.append("nofollow")
        if a.get("target") == "_blank" and not {"noopener", "noreferrer"} & {r.lower() for r in rel}:
            notes.append("target=_blank without noopener")
        if kind in ("javascript", "no href"):
            notes.append("not crawlable")
        rows.append({"type": kind, "link": href[:120], "text": txt[:60], "notes": ", ".join(notes)})
    flagged = sum(1 for r in rows if r["notes"] and r["notes"] != "nofollow")
    return rep(p, {"answer": f"{len(rows)} links, {counts['internal']} internal, {counts['external']} external, {flagged} need attention", "totalLinks": len(rows), "internal": counts["internal"], "external": counts["external"],
                   "anchors": counts["anchor"], "email": counts["email"], "phone": counts["phone"], "needAttention": flagged, "links": rows}, limits)


# ------------------------------------------------------------------ 12
@tool(CAT, "html-image-alt-auditor", "audit", "HTML Image Alt Text Auditor", "ឧបករណ៍ត្រួតពិនិត្យអក្សរ Alt រូបភាព HTML",
      "Check every image in pasted HTML for missing or empty alt text, lazy loading and width and height attributes.",
      "ពិនិត្យរូបភាពនីមួយៗក្នុង HTML ដែលបិទភ្ជាប់ រកអក្សរ alt បាត់ ឬទទេ lazy loading និងគុណលក្ខណៈ width និង height។",
      [area("html", "HTML", '<img src="/logo.png" alt="ShadowTools logo" width="120" height="40">\n<img src="/hero.jpg">\n<img src="/spacer.gif" alt="">\n<img src="/photo.jpg" alt="photo" loading="lazy">')])
def html_image_alt_auditor(p, files_in, limits):
    imgs = _soup(p["html"]).find_all("img")
    if not imgs:
        raise err("NO_IMAGES", "No <img> tags were found in the HTML.")
    rows, miss, empty, nolazy, nodim = [], 0, 0, 0, 0
    for i, im in enumerate(imgs[:3000], 1):
        alt = im.get("alt")
        status = "missing" if alt is None else ("empty (decorative)" if not alt.strip() else "ok")
        miss += status == "missing"
        empty += status.startswith("empty")
        lazy = (im.get("loading") or "").lower() == "lazy"
        dims = bool(im.get("width") and im.get("height"))
        nolazy += 0 if lazy else 1
        nodim += 0 if dims else 1
        notes = []
        if status == "missing":
            notes.append("add alt text")
        if alt and len(alt) > 125:
            notes.append("alt is long (over 125 characters)")
        if not dims:
            notes.append("no width and height (layout shift)")
        rows.append({"#": i, "image": (im.get("src") or im.get("data-src") or "")[:80], "alt": status if status != "ok" else alt[:60], "lazy": "yes" if lazy else "no", "size set": "yes" if dims else "no", "notes": ", ".join(notes)})
    return rep(p, {"answer": f"{len(imgs)} images: {miss} without alt, {empty} empty alt", "images": len(imgs), "missingAlt": miss, "emptyAlt": empty, "notLazy": nolazy, "noDimensions": nodim, "details": rows}, limits)


# ------------------------------------------------------------------ 13
_BAD_PATH = re.compile(r"[\s\"'`;{}$\\<>|]")


@tool(CAT, "redirect-rules-generator", "generate", "Redirect Rules Generator", "ឧបករណ៍បង្កើតច្បាប់ Redirect",
      "Turn a list of old and new addresses into redirect rules for Apache .htaccess, Nginx, Vercel and Netlify, and spot loops and chains.",
      "បម្លែងបញ្ជីអាសយដ្ឋានចាស់ និងថ្មីទៅជាច្បាប់ redirect សម្រាប់ Apache .htaccess Nginx Vercel និង Netlify ព្រមទាំងរក loop និងច្រវាក់។",
      [area("pairs", "Old and new addresses (one per line: /old -> /new)", "/old-page -> /new-page\n/blog/2020/post -> https://example.com/articles/post\n/shop -> /store"),
       sel("code", "Redirect type", "301", [("301", "301 Permanent"), ("302", "302 Temporary"), ("307", "307 Temporary (keeps method)"), ("308", "308 Permanent (keeps method)")]),
       sel("target", "Server", "all", [("all", "All four"), ("apache", "Apache .htaccess"), ("nginx", "Nginx"), ("vercel", "Vercel"), ("netlify", "Netlify")])])
def redirect_rules_generator(p, files_in, limits):
    pairs, seen = [], set()
    for ln in lines_of(p["pairs"], cap=2000):
        m = re.split(r"\s*(?:->|=>|,|\t)\s*|\s+", ln, maxsplit=1)
        if len(m) != 2 or not m[0] or not m[1]:
            raise err("INVALID_PAIR", f"'{ln[:60]}' needs an old and a new address, like /old -> /new.")
        old, new = m[0].strip(), m[1].strip()
        if not old.startswith("/"):
            raise err("INVALID_PATH", f"The old address '{old[:50]}' must start with /.")
        if not (new.startswith("/") or URL_RE.match(new)):
            raise err("INVALID_PATH", f"The new address '{new[:50]}' must start with / or http(s)://.")
        for v in (old, new):
            if _BAD_PATH.search(v):
                raise err("UNSAFE_PATH", f"'{v[:50]}' has spaces or characters that are not safe in server rules (quotes, semicolons, braces, $, backslash, angle brackets, |).")
        if old in seen:
            raise err("DUPLICATE_SOURCE", f"The old address '{old}' is listed twice.")
        seen.add(old)
        pairs.append((old, new))
    code = int(p["code"])
    olds = {o for o, _ in pairs}
    notes = []
    for o, n in pairs:
        if o == n:
            notes.append({"problem": "loop", "rule": f"{o} -> {n}"})
        elif n in olds:
            notes.append({"problem": "chain (the target is redirected again)", "rule": f"{o} -> {n}"})
    perm = code in (301, 308)
    blocks = {}
    blocks["apache"] = "\n".join(f"Redirect {code} {o} {n}" for o, n in pairs)
    blocks["nginx"] = "\n".join(f"location = {o} {{ return {code} {n}; }}" for o, n in pairs)
    blocks["vercel"] = json.dumps({"redirects": [{"source": o, "destination": n, "permanent": perm} for o, n in pairs]}, indent=2)
    blocks["netlify"] = "\n".join(f"{o} {n} {code}" for o, n in pairs)
    names = {"apache": "htaccess", "nginx": "nginxConf", "vercel": "vercelJson", "netlify": "netlifyRedirects"}
    data = {"answer": f"{len(pairs)} redirect rules", "rules": len(pairs), "type": code, "problemsFound": len(notes)}
    for k in (["apache", "nginx", "vercel", "netlify"] if p["target"] == "all" else [p["target"]]):
        data[names[k]] = blocks[k]
    if notes:
        data["problems"] = notes
    return rep(p, data, limits)


# ------------------------------------------------------------------ 14
UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id"]


def _utm_clean(v: str) -> str:
    return re.sub(r"\s+", "-", v.strip())


@tool(CAT, "utm-campaign-url-builder", "generate", "UTM Campaign URL Builder", "ឧបករណ៍បង្កើត UTM Campaign URL",
      "Add UTM tracking parameters to one or many addresses, or read the UTM values out of existing links.",
      "បន្ថែមប៉ារ៉ាម៉ែត្រតាមដាន UTM ទៅអាសយដ្ឋានមួយ ឬច្រើន ឬអានតម្លៃ UTM ពីតំណដែលមានស្រាប់។",
      [sel("mode", "What to do", "build", [("build", "Add UTM parameters"), ("parse", "Read UTM parameters")]), area("urls", "Addresses (one per line)", "https://example.com/pricing\nhttps://example.com/blog?ref=home"),
       text("source", "Source", "newsletter", "newsletter", "newsletter"), text("medium", "Medium", "email", "email", "email"), text("campaign", "Campaign", "spring-sale", "spring-sale", "spring-sale"),
       text("term", "Term (optional)", "", "running shoes", ""), text("content", "Content (optional)", "", "blue-button", ""), text("campaign_id", "Campaign ID (optional)", "", "spring_2026", ""), boolean("lowercase", "Make values lowercase", True)])
def utm_campaign_url_builder(p, files_in, limits):
    urls = lines_of(p["urls"], cap=1000)
    if p["mode"] == "parse":
        rows = []
        for u in urls:
            if not URL_RE.match(u):
                rows.append({"url": u[:80], **{k: "" for k in UTM_KEYS}, "note": "not a full address"})
                continue
            q = dict(parse_qsl(urlsplit(u).query, keep_blank_values=True))
            rows.append({"url": u[:80], **{k: q.get(k, "") for k in UTM_KEYS}, "note": "" if any(k in q for k in UTM_KEYS) else "no UTM parameters"})
        tagged = sum(1 for r in rows if not r["note"])
        return rep(p, {"answer": f"{tagged} of {len(rows)} links have UTM parameters", "links": len(rows), "tagged": tagged, "parsed": rows}, limits)
    vals = {"utm_source": p["source"], "utm_medium": p["medium"], "utm_campaign": p["campaign"], "utm_term": p["term"], "utm_content": p["content"], "utm_id": p["campaign_id"]}
    for k in ("utm_source", "utm_medium", "utm_campaign"):
        if not vals[k].strip():
            raise err("MISSING_UTM", f"Please fill in {k[4:]}. Source, medium and campaign are required.")
    vals = {k: (_utm_clean(v).lower() if p["lowercase"] else _utm_clean(v)) for k, v in vals.items() if v.strip()}
    out = []
    for u in urls:
        if not URL_RE.match(u):
            raise err("INVALID_URL", f"'{u[:60]}' must start with http:// or https://.")
        sp = urlsplit(u)
        q = [(k, v) for k, v in parse_qsl(sp.query, keep_blank_values=True) if k not in UTM_KEYS] + list(vals.items())
        out.append(urlunsplit((sp.scheme, sp.netloc, sp.path, urlencode(q, quote_via=quote), sp.fragment)))
    return rep(p, {"answer": f"{len(out)} tagged address(es)", "addresses": len(out), "parameters": len(vals), "taggedUrls": "\n".join(out)}, limits)


# ------------------------------------------------------------------ 15
@tool(CAT, "security-txt-generator", "generate", "security.txt Generator", "ឧបករណ៍បង្កើត security.txt",
      "Create an RFC 9116 security.txt file with Contact, Expires, Encryption, Policy and Canonical lines, and check the required fields.",
      "បង្កើតឯកសារ security.txt តាម RFC 9116 ជាមួយបន្ទាត់ Contact Expires Encryption Policy និង Canonical ហើយពិនិត្យវាលដែលតម្រូវ។",
      [area("contact", "Contact (one per line: mailto:, https:// or tel:)", "mailto:security@example.com\nhttps://example.com/report"), num("days", "Valid for how many days", 365, 1, 365, "RFC 9116 asks for less than one year."),
       text("expires", "Or an exact expiry date (YYYY-MM-DD, overrides days)", "", "2030-06-30", ""), text("encryption", "Encryption key address", "", "https://example.com/pgp-key.txt", ""), text("policy", "Policy address", "", "https://example.com/policy", ""),
       text("acknowledgments", "Acknowledgments address", "", "https://example.com/thanks", ""), text("languages", "Preferred languages", "en, km", "en", "en, km"), text("canonical", "Canonical address of this file", "https://example.com/.well-known/security.txt", "", "https://example.com/.well-known/security.txt"),
       text("hiring", "Hiring address", "", "https://example.com/jobs", "")])
def security_txt_generator(p, files_in, limits):
    contacts = lines_of(p["contact"], cap=20)
    if not contacts:
        raise err("MISSING_CONTACT", "Please add at least one contact.")
    for c in contacts:
        if not re.match(r"^(mailto:[^@\s]+@[^@\s]+\.[^@\s]+|https://\S+|tel:\+?[0-9 ()-]{5,})$", c):
            raise err("INVALID_CONTACT", f"Contact '{c[:60]}' must be mailto:name@host, https://... or tel:+number (RFC 9116 asks for https for web addresses).")
    today = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    if p["expires"].strip():
        try:
            d = dt.date.fromisoformat(p["expires"].strip())
        except ValueError:
            raise err("INVALID_DATE", "The expiry date must be a real date like 2030-06-30.") from None
        exp = dt.datetime(d.year, d.month, d.day, 23, 59, 59, tzinfo=dt.timezone.utc)
        if exp <= today:
            raise err("DATE_IN_PAST", "The expiry date is already in the past.")
    else:
        exp = today + dt.timedelta(days=p["days"])
    out = [f"Contact: {c}" for c in contacts] + [f"Expires: {exp.strftime('%Y-%m-%dT%H:%M:%SZ')}"]
    for key, val in (("Encryption", p["encryption"]), ("Acknowledgments", p["acknowledgments"]), ("Policy", p["policy"]), ("Hiring", p["hiring"]), ("Canonical", p["canonical"])):
        v = val.strip()
        if v:
            if not v.startswith("https://"):
                raise err("INVALID_URL", f"{key} must be an https:// address.")
            out.append(f"{key}: {v}")
    if p["languages"].strip():
        langs = [x.strip() for x in p["languages"].split(",") if x.strip()]
        if not all(_LANG_RE.match(x) for x in langs):
            raise err("INVALID_LANGUAGE", "Preferred languages must be codes like en, km, fr.")
        out.append("Preferred-Languages: " + ", ".join(langs))
    days = (exp - today).days
    notes = [{"check": "Expiry", "note": f"Expires in {days} days." + (" RFC 9116 recommends under one year." if days > 366 else "")}, {"check": "Location", "note": "Serve it at /.well-known/security.txt over HTTPS."}]
    return rep(p, {"answer": f"security.txt with {len(contacts)} contact(s), expires {exp.date()}", "contacts": len(contacts), "expires": exp.strftime("%Y-%m-%d"), "daysValid": days, "checks": notes, "securityTxt": "\n".join(out) + "\n"}, limits)


# ------------------------------------------------------------------ 16
@tool(CAT, "ads-txt-app-ads-generator", "generate", "ads.txt & app-ads.txt Generator", "ឧបករណ៍បង្កើត ads.txt និង app-ads.txt",
      "Validate and tidy ads.txt or app-ads.txt lines: check the format, relationship, duplicates and variables, then copy the cleaned file.",
      "ផ្ទៀងផ្ទាត់ និងរៀបចំបន្ទាត់ ads.txt ឬ app-ads.txt៖ ពិនិត្យទម្រង់ ទំនាក់ទំនង ស្ទួន និងអថេរ ហើយចម្លងឯកសារដែលស្អាត។",
      [area("lines", "Lines (domain, account ID, DIRECT or RESELLER, certification ID)", "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\nappnexus.com, 1234, RESELLER\nCONTACT=ads@example.com\nsubdomain=news.example.com"),
       sel("sort", "Order", "keep", [("keep", "Keep my order"), ("domain", "Sort by domain")]), boolean("dedupe", "Remove duplicate lines", True), boolean("comments", "Keep comments", True)])
def ads_txt_app_ads_generator(p, files_in, limits):
    VARS = {"contact", "subdomain", "inventorypartnerdomain", "ownerdomain", "managerdomain"}
    rows, issues, seen, out = [], [], set(), []
    for i, ln in enumerate(lines_of(p["lines"], cap=20000), 1):
        if ln.startswith("#"):
            if p["comments"]:
                out.append((1, "", ln))
            continue
        body, _, cm = ln.partition("#")
        body = body.strip()
        if "=" in body and "," not in body:
            k, v = [x.strip() for x in body.split("=", 1)]
            if k.lower() not in VARS or not v:
                issues.append({"line": i, "level": "error", "message": f"Unknown or empty variable '{k}'."})
                continue
            if k.lower() in ("subdomain", "inventorypartnerdomain", "ownerdomain", "managerdomain") and not DOMAIN_RE.match(v):
                issues.append({"line": i, "level": "error", "message": f"'{v}' is not a valid domain."})
                continue
            out.append((2, "~" + k, f"{k.upper()}={v}"))
            continue
        parts = [x.strip() for x in body.split(",")]
        if len(parts) < 3 or len(parts) > 4:
            issues.append({"line": i, "level": "error", "message": "Needs 3 or 4 fields: domain, account ID, DIRECT or RESELLER, optional certification ID."})
            continue
        dom, acct, rel = parts[0].lower(), parts[1], parts[2].upper()
        cert = parts[3] if len(parts) == 4 else ""
        if not DOMAIN_RE.match(dom):
            issues.append({"line": i, "level": "error", "message": f"'{dom}' is not a valid advertising system domain."})
            continue
        if not acct or re.search(r"\s", acct):
            issues.append({"line": i, "level": "error", "message": "The account ID is empty or has spaces."})
            continue
        if rel not in ("DIRECT", "RESELLER"):
            issues.append({"line": i, "level": "error", "message": f"The relationship must be DIRECT or RESELLER, not '{parts[2]}'."})
            continue
        if cert and not re.match(r"^[0-9a-fA-F]{8,32}$", cert):
            issues.append({"line": i, "level": "warning", "message": f"Certification ID '{cert}' is not a typical hex value."})
        line = ", ".join([dom, acct, rel] + ([cert.lower()] if cert else []))
        key = (dom, acct, rel)
        if key in seen:
            issues.append({"line": i, "level": "warning", "message": "Duplicate line" + (" (removed)." if p["dedupe"] else ".")})
            if p["dedupe"]:
                continue
        seen.add(key)
        rows.append({"domain": dom, "account": acct, "relationship": rel, "certification": cert})
        out.append((0, dom, line + ((" #" + cm.strip()) if cm.strip() and p["comments"] else "")))
    if not rows and not any(o[0] == 2 for o in out):
        raise err("NO_VALID_LINES", "No valid lines were found.")
    if p["sort"] == "domain":
        out.sort(key=lambda o: (o[0] != 0, o[1]))
    errors = sum(1 for x in issues if x["level"] == "error")
    data = {"answer": f"{len(rows)} valid lines, {errors} error(s)", "validLines": len(rows), "errors": errors, "warnings": len(issues) - errors, "direct": sum(1 for r in rows if r["relationship"] == "DIRECT"),
            "reseller": sum(1 for r in rows if r["relationship"] == "RESELLER"), "cleanedFile": "\n".join(o[2] for o in out) + "\n"}
    if issues:
        data["issues"] = issues[:200]
    return rep(p, data, limits)


# ================================================================== top-up: tools 17-20
def _parse_headers(raw: str) -> dict[str, list[str]]:
    """Header name (lower case) -> list of values. A status line (HTTP/1.1 200 OK) and blank lines are ignored."""
    out: dict[str, list[str]] = {}
    last = None
    for ln in lines_of(raw, cap=500, keep_blank=True):
        if not ln.strip() or re.match(r"^HTTP/\d", ln.strip(), re.I):
            continue
        if ln[:1] in (" ", "\t") and last:
            out[last][-1] += " " + ln.strip()
            continue
        if ":" not in ln:
            continue
        name, _, val = ln.partition(":")
        name = name.strip().lower()
        if not re.fullmatch(r"[a-z0-9!#$%&'*+.^_`|~-]{1,100}", name):
            continue
        out.setdefault(name, []).append(val.strip())
        last = name
    return out


def _csp_directives(v: str) -> dict[str, list[str]]:
    d = {}
    for part in v.split(";"):
        bits = part.strip().split()
        if bits:
            d.setdefault(bits[0].lower(), bits[1:])
    return d


GRADES = ((90, "A"), (80, "B"), (65, "C"), (50, "D"), (0, "F"))


# ------------------------------------------------------------------ 17
@tool(CAT, "http-security-headers-checker", "audit", "HTTP Security Headers Checker", "ឧបករណ៍ពិនិត្យ HTTP Security Headers",
      "Paste the response headers of a page and get a score and advice for HSTS, Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy and version leaks.",
      "បិទភ្ជាប់ headers ឆ្លើយតបនៃទំព័រ ហើយទទួលពិន្ទុ និងដំបូន្មានអំពី HSTS CSP X-Frame-Options X-Content-Type-Options Referrer-Policy Permissions-Policy និងការលេចធ្លាយកំណែ។",
      [area("headers", "Response headers (as copied from the browser or curl -I)",
            "HTTP/1.1 200 OK\nStrict-Transport-Security: max-age=31536000; includeSubDomains\nContent-Security-Policy: default-src 'self'; frame-ancestors 'none'\nX-Content-Type-Options: nosniff\nReferrer-Policy: strict-origin-when-cross-origin\nPermissions-Policy: camera=(), microphone=()\nCross-Origin-Opener-Policy: same-origin\nServer: nginx")])
def http_security_headers_checker(p, files_in, limits):
    h = _parse_headers(p["headers"])
    if not h:
        raise err("NO_HEADERS", "No headers were found. Paste lines like 'Name: value'.")
    rows = []

    def add(name, weight, state, value, advice):
        pts = {"pass": weight, "warn": weight / 2, "missing": 0, "fail": 0}[state]
        rows.append({"header": name, "status": state, "points": pts, "max": weight, "value": (value or "")[:120], "advice": advice})

    def first(k):
        return (h.get(k) or [""])[0]

    hs = first("strict-transport-security")
    m = re.search(r"max-age\s*=\s*(\d+)", hs, re.I)
    age = int(m.group(1)) if m else 0
    if not hs:
        add("Strict-Transport-Security", 20, "missing", "", "Add 'Strict-Transport-Security: max-age=31536000; includeSubDomains' so browsers always use HTTPS.")
    elif age < 15552000:
        add("Strict-Transport-Security", 20, "warn", hs, f"max-age is {age} s. Use at least 15552000 (180 days), ideally 31536000 (1 year).")
    else:
        add("Strict-Transport-Security", 20, "pass", hs, "Good." + ("" if "includesubdomains" in hs.lower() else " Consider adding includeSubDomains."))
    csp = first("content-security-policy")
    dirs = _csp_directives(csp) if csp else {}
    if not csp:
        add("Content-Security-Policy", 25, "missing", "", "Add a Content-Security-Policy that limits where scripts, styles and frames may load from.")
    else:
        risky = []
        for k in ("default-src", "script-src"):
            vals = dirs.get(k, [])
            if "'unsafe-inline'" in vals or "'unsafe-eval'" in vals:
                risky.append(f"{k} allows {'unsafe-inline' if chr(39) + 'unsafe-inline' + chr(39) in vals else 'unsafe-eval'}")
            if "*" in vals or "data:" in vals and k == "script-src":
                risky.append(f"{k} is too open")
        if "default-src" not in dirs and "script-src" not in dirs:
            risky.append("no default-src or script-src")
        add("Content-Security-Policy", 25, "warn" if risky else "pass", csp, ("Weak: " + "; ".join(risky) + ".") if risky else "Good.")
    xfo = first("x-frame-options").upper()
    if xfo in ("DENY", "SAMEORIGIN") or "frame-ancestors" in dirs:
        add("X-Frame-Options", 10, "pass", xfo or "frame-ancestors in CSP", "Clickjacking is covered.")
    elif xfo:
        add("X-Frame-Options", 10, "warn", xfo, "ALLOW-FROM is obsolete. Use DENY, SAMEORIGIN or CSP frame-ancestors.")
    else:
        add("X-Frame-Options", 10, "missing", "", "Add 'X-Frame-Options: DENY' (or SAMEORIGIN), or CSP frame-ancestors, to stop clickjacking.")
    xc = first("x-content-type-options").lower()
    add("X-Content-Type-Options", 10, "pass" if xc == "nosniff" else "missing", xc, "Good." if xc == "nosniff" else "Add 'X-Content-Type-Options: nosniff'.")
    rp = first("referrer-policy").lower()
    good, ok = {"no-referrer", "same-origin", "strict-origin", "strict-origin-when-cross-origin"}, {"no-referrer-when-downgrade", "origin", "origin-when-cross-origin"}
    last_rp = [x.strip() for x in rp.split(",")][-1] if rp else ""
    if not rp:
        add("Referrer-Policy", 10, "missing", "", "Add 'Referrer-Policy: strict-origin-when-cross-origin'.")
    elif last_rp in good:
        add("Referrer-Policy", 10, "pass", rp, "Good.")
    else:
        add("Referrer-Policy", 10, "warn" if last_rp in ok else "fail", rp, "This policy can leak full addresses. Prefer strict-origin-when-cross-origin.")
    pp = first("permissions-policy")
    if pp:
        add("Permissions-Policy", 10, "pass", pp, "Good.")
    elif h.get("feature-policy"):
        add("Permissions-Policy", 10, "warn", first("feature-policy"), "Feature-Policy is the old name. Use Permissions-Policy.")
    else:
        add("Permissions-Policy", 10, "missing", "", "Add a Permissions-Policy such as 'camera=(), microphone=(), geolocation=()'.")
    coop = first("cross-origin-opener-policy").lower()
    add("Cross-Origin-Opener-Policy", 5, "pass" if coop in ("same-origin", "same-origin-allow-popups") else ("warn" if coop else "missing"), coop,
        "Good." if coop in ("same-origin", "same-origin-allow-popups") else "Add 'Cross-Origin-Opener-Policy: same-origin' to isolate the window from other sites.")
    leaks = []
    if re.search(r"\d", first("server")):
        leaks.append(f"Server: {first('server')[:40]}")
    if h.get("x-powered-by"):
        leaks.append(f"X-Powered-By: {first('x-powered-by')[:40]}")
    add("No version disclosure", 10, "pass" if not leaks else "warn", ", ".join(leaks), "Good." if not leaks else "Hide the software name and version (Server, X-Powered-By).")
    score = int(round(sum(r["points"] for r in rows)))
    grade = next(g for t, g in GRADES if score >= t)
    missing = [r["header"] for r in rows if r["status"] in ("missing", "fail")]
    return rep(p, {"answer": f"Grade {grade}: {score}/100", "score": score, "grade": grade, "headersFound": len(h), "missing": ", ".join(missing) or "none", "checks": rows}, limits)


# ------------------------------------------------------------------ 18
def _parse_cookie(line: str) -> dict:
    line = re.sub(r"^\s*set-cookie\s*:\s*", "", line, flags=re.I).strip()
    parts = [x.strip() for x in line.split(";")]
    nm, eq, val = parts[0].partition("=")
    if not eq or not nm.strip():
        raise err("INVALID_COOKIE", f"'{line[:50]}' does not start with name=value.")
    ck = {"name": nm.strip(), "value": val, "attrs": {}}
    for a in parts[1:]:
        if not a:
            continue
        k, _, v = a.partition("=")
        ck["attrs"][k.strip().lower()] = v.strip()
    return ck


@tool(CAT, "cookie-set-cookie-parser", "audit", "Set-Cookie Parser & Auditor", "ឧបករណ៍វិភាគ និងត្រួតពិនិត្យ Set-Cookie",
      "Paste Set-Cookie header lines and see every attribute (Secure, HttpOnly, SameSite, Max-Age, Domain, Path), the lifetime, and security problems for each cookie.",
      "បិទភ្ជាប់បន្ទាត់ Set-Cookie ហើយមើលគ្រប់គុណលក្ខណៈ (Secure HttpOnly SameSite Max-Age Domain Path) អាយុកាល និងបញ្ហាសុវត្ថិភាពនៃ cookie នីមួយៗ។",
      [area("cookies", "Set-Cookie lines (one per line)", "Set-Cookie: sessionid=abc123; Path=/; Secure; HttpOnly; SameSite=Lax\nSet-Cookie: theme=dark; Max-Age=31536000; Path=/\nSet-Cookie: __Host-token=xyz; Secure; Path=/; SameSite=Strict; HttpOnly")])
def cookie_set_cookie_parser(p, files_in, limits):
    rows, issues_total = [], 0
    for ln in lines_of(p["cookies"], cap=200):
        ck = _parse_cookie(ln)
        a, name, issues = ck["attrs"], ck["name"], []
        samesite = a.get("samesite", "").lower()
        secure, httponly = "secure" in a, "httponly" in a
        sensitive = bool(re.search(r"(sess|sid|token|auth|jwt|login|csrf|xsrf)", name, re.I))
        if samesite == "none" and not secure:
            issues.append("SameSite=None requires Secure (browsers reject it)")
        if not secure:
            issues.append("missing Secure: the cookie can be sent over plain HTTP")
        if not httponly:
            issues.append("missing HttpOnly: scripts can read it" + (" (looks sensitive)" if sensitive else ""))
        if not samesite:
            issues.append("no SameSite: browsers default to Lax")
        elif samesite not in ("lax", "strict", "none"):
            issues.append(f"invalid SameSite value '{a.get('samesite')}'")
        if name.startswith("__Host-") and not (secure and a.get("path") == "/" and "domain" not in a):
            issues.append("__Host- prefix needs Secure, Path=/ and no Domain")
        if name.startswith("__Secure-") and not secure:
            issues.append("__Secure- prefix needs Secure")
        life = None
        if "max-age" in a:
            try:
                life = int(a["max-age"])
            except ValueError:
                issues.append("Max-Age is not a number")
        if life is not None and life > 400 * 86400:
            issues.append("lifetime is over 400 days (Chrome caps it at 400 days)")
        kind = "session" if ("max-age" not in a and "expires" not in a) else "persistent"
        if "domain" in a and not name.startswith("__Host-"):
            issues.append(f"Domain={a['domain']} shares the cookie with all sub-domains")
        issues_total += len(issues)
        rows.append({"name": name[:40], "type": kind, "lifetimeDays": round(life / 86400, 2) if life is not None else "", "secure": "yes" if secure else "no", "httpOnly": "yes" if httponly else "no",
                     "sameSite": samesite or "(not set)", "domain": a.get("domain", ""), "path": a.get("path", ""), "issues": len(issues), "problems": "; ".join(issues)})
    worst = max(rows, key=lambda r: r["issues"])
    return rep(p, {"answer": f"{len(rows)} cookie(s), {issues_total} issue(s)", "cookies": len(rows), "issues": issues_total, "cookiesWithoutSecure": sum(r["secure"] == "no" for r in rows),
                   "cookiesWithoutHttpOnly": sum(r["httpOnly"] == "no" for r in rows), "mostIssues": worst["name"], "details": rows}, limits)


# ------------------------------------------------------------------ 19
def _color_ok(v: str, label: str) -> str:
    v = v.strip()
    if not re.fullmatch(r"#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})", v):
        raise err("INVALID_COLOR", f"{label} must be a HEX colour like #2563eb.")
    return v.lower()


@tool(CAT, "manifest-webmanifest-generator", "generate", "Web App Manifest Generator", "ឧបករណ៍បង្កើត Web App Manifest",
      "Create a PWA manifest.webmanifest file with icons, colours and display mode, plus the link and meta tags to put in your page head.",
      "បង្កើតឯកសារ PWA manifest.webmanifest ជាមួយរូបតំណាង ពណ៌ និងរបៀបបង្ហាញ ព្រមទាំង tag link និង meta សម្រាប់ដាក់ក្នុង head។",
      [text("name", "App name", "ShadowTools", "My App", "ShadowTools"), text("short_name", "Short name (up to 12 letters)", "Shadow", "My App", "Shadow"), text("description", "Description", "Free online file tools", "What the app does", "Free online file tools"),
       text("start_url", "Start address", "/", "/", "/"), text("scope", "Scope", "/", "/", "/"), sel("display", "Display mode", "standalone", [("standalone", "Standalone (looks like an app)"), ("fullscreen", "Fullscreen"), ("minimal-ui", "Minimal UI"), ("browser", "Browser tab")]),
       sel("orientation", "Orientation", "any", [("any", "Any"), ("portrait", "Portrait"), ("landscape", "Landscape")]), text("theme_color", "Theme colour", "#2563eb", "#2563eb", "#2563eb"), text("background_color", "Background colour", "#ffffff", "#ffffff", "#ffffff"),
       text("lang", "Language code", "en", "en", "en"), text("icon_path", "Icon path pattern (use {size})", "/icons/icon-{size}.png", "/icons/icon-{size}.png", "/icons/icon-{size}.png"), text("sizes", "Icon sizes (comma separated)", "192,512", "192,512", "192,512"),
       boolean("maskable", "Also add a maskable version of the largest icon", True)])
def manifest_webmanifest_generator(p, files_in, limits):
    name, short = p["name"].strip(), p["short_name"].strip()
    if not name:
        raise err("MISSING_NAME", "Please enter the app name.")
    if len(name) > 45:
        raise err("NAME_TOO_LONG", "The name should be at most 45 letters.")
    sizes = []
    for s in re.split(r"[,\s]+", p["sizes"].strip()):
        if not s:
            continue
        if not s.isdigit() or not 16 <= int(s) <= 1024:
            raise err("INVALID_SIZE", f"Icon size '{s[:10]}' must be a number from 16 to 1024.")
        if int(s) not in sizes:
            sizes.append(int(s))
    if not sizes:
        raise err("INVALID_SIZE", "Please enter at least one icon size, for example 192,512.")
    if "{size}" not in p["icon_path"]:
        raise err("INVALID_ICON_PATH", "The icon path must contain {size}, for example /icons/icon-{size}.png.")
    start, scope = p["start_url"].strip() or "/", p["scope"].strip() or "/"
    if start.startswith("/") and scope.startswith("/") and not start.startswith(scope):
        raise err("START_OUTSIDE_SCOPE", f"The start address {start} is outside the scope {scope}.")
    theme, bg = _color_ok(p["theme_color"], "Theme colour"), _color_ok(p["background_color"], "Background colour")
    icons = [{"src": p["icon_path"].replace("{size}", str(s)), "sizes": f"{s}x{s}", "type": "image/png", "purpose": "any"} for s in sorted(sizes)]
    if p["maskable"]:
        big = max(sizes)
        icons.append({"src": p["icon_path"].replace("{size}", str(big)), "sizes": f"{big}x{big}", "type": "image/png", "purpose": "maskable"})
    man = {"name": name, "short_name": short or name[:12], "description": p["description"].strip(), "start_url": start, "scope": scope, "display": p["display"], "orientation": p["orientation"],
           "theme_color": theme, "background_color": bg, "lang": p["lang"].strip() or "en", "icons": icons}
    man = {k: v for k, v in man.items() if v != ""}
    notes = []
    if len(short) > 12:
        notes.append("The short name is over 12 letters and may be cut off on home screens.")
    if not (any(s >= 192 for s in sizes) and any(s >= 512 for s in sizes)):
        notes.append("Chrome needs a 192x192 and a 512x512 icon to offer installation.")
    notes.append("Serve the file with the content type application/manifest+json.")
    head = f'<link rel="manifest" href="/manifest.webmanifest">\n<meta name="theme-color" content="{theme}">'
    return rep(p, {"answer": f"Manifest with {len(icons)} icon(s)", "icons": len(icons), "installable": "yes" if not any("Chrome needs" in n for n in notes) else "needs 192 and 512 icons",
                   "manifestJson": json.dumps(man, indent=2, ensure_ascii=False), "headTags": head, "notes": "\n".join(notes)}, limits)


# ------------------------------------------------------------------ 20
@tool(CAT, "rss-atom-feed-generator", "generate", "RSS & Atom Feed Generator", "ឧបករណ៍បង្កើត RSS និង Atom Feed",
      "Build a valid RSS 2.0 or Atom feed from a list of posts (title, address, date, summary), with correct dates and escaped text.",
      "បង្កើត RSS 2.0 ឬ Atom feed ត្រឹមត្រូវពីបញ្ជីអត្ថបទ (ចំណងជើង អាសយដ្ឋាន កាលបរិច្ឆេទ សេចក្តីសង្ខេប) ជាមួយកាលបរិច្ឆេទត្រឹមត្រូវ និងអត្ថបទដែលបានគេចចេញ។",
      [sel("format", "Feed type", "rss", [("rss", "RSS 2.0"), ("atom", "Atom 1.0")]), text("title", "Feed title", "My Blog", "My Blog", "My Blog"), text("link", "Website address", "https://example.com/", "https://example.com/", "https://example.com/"),
       text("description", "Feed description", "Latest posts", "Latest posts", "Latest posts"), text("language", "Language", "en", "en", "en"), text("author", "Author name", "Jane Doe", "Jane Doe", "Jane Doe"),
       text("feed_url", "Feed address (for Atom self link)", "https://example.com/feed.xml", "https://example.com/feed.xml", "https://example.com/feed.xml"),
       area("items", "Posts (one per line: Title | Address | YYYY-MM-DD | Summary)", "Hello world | https://example.com/hello | 2026-01-05 | Our first post\nSecond post | https://example.com/second | 2026-02-10 | More news & updates")])
def rss_atom_feed_generator(p, files_in, limits):
    import datetime as _dt
    from email.utils import format_datetime
    title, link = p["title"].strip(), p["link"].strip()
    if not title:
        raise err("MISSING_TITLE", "Please enter the feed title.")
    if not _is_url(link):
        raise err("INVALID_URL", "The website address must start with http:// or https://.")
    items = []
    for ln in lines_of(p["items"], cap=500):
        bits = [b.strip() for b in ln.split("|")]
        if len(bits) < 3:
            raise err("INVALID_ITEM", f"'{ln[:50]}' needs Title | Address | Date.")
        t, u, d = bits[0], bits[1], bits[2]
        if not t or not _is_url(u):
            raise err("INVALID_ITEM", f"'{ln[:50]}' needs a title and a full address.")
        try:
            day = _dt.datetime.strptime(d, "%Y-%m-%d").replace(tzinfo=_dt.timezone.utc)
        except ValueError:
            raise err("INVALID_DATE", f"'{d[:20]}' must be a real date like 2026-01-31.") from None
        items.append((t, u, day, " | ".join(bits[3:])))
    if not items:
        raise err("NO_ITEMS", "Please add at least one post.")
    items.sort(key=lambda x: x[2], reverse=True)
    latest = items[0][2]
    x = xesc
    if p["format"] == "rss":
        out = ['<?xml version="1.0" encoding="UTF-8"?>', '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">', "  <channel>", f"    <title>{x(title)}</title>", f"    <link>{x(link)}</link>",
               f"    <description>{x(p['description'].strip() or title)}</description>", f"    <language>{x(p['language'].strip() or 'en')}</language>", f"    <lastBuildDate>{format_datetime(latest)}</lastBuildDate>"]
        if _is_url(p["feed_url"].strip()):
            out.append(f'    <atom:link href="{x(p["feed_url"].strip(), QUOT)}" rel="self" type="application/rss+xml"/>')
        for t, u, d, s in items:
            out += ["    <item>", f"      <title>{x(t)}</title>", f"      <link>{x(u)}</link>", f'      <guid isPermaLink="true">{x(u)}</guid>', f"      <pubDate>{format_datetime(d)}</pubDate>"]
            if s:
                out.append(f"      <description>{x(s)}</description>")
            if p["author"].strip():
                out.append(f"      <dc:creator xmlns:dc=\"http://purl.org/dc/elements/1.1/\">{x(p['author'].strip())}</dc:creator>")
            out.append("    </item>")
        out += ["  </channel>", "</rss>"]
    else:
        iso = lambda d: d.strftime("%Y-%m-%dT%H:%M:%SZ")
        out = ['<?xml version="1.0" encoding="UTF-8"?>', f'<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="{x(p["language"].strip() or "en", QUOT)}">', f"  <title>{x(title)}</title>", f'  <link href="{x(link, QUOT)}"/>']
        if _is_url(p["feed_url"].strip()):
            out.append(f'  <link href="{x(p["feed_url"].strip(), QUOT)}" rel="self"/>')
        out += [f"  <id>{x(link)}</id>", f"  <updated>{iso(latest)}</updated>"]
        if p["description"].strip():
            out.append(f"  <subtitle>{x(p['description'].strip())}</subtitle>")
        if p["author"].strip():
            out.append(f"  <author><name>{x(p['author'].strip())}</name></author>")
        for t, u, d, s in items:
            out += ["  <entry>", f"    <title>{x(t)}</title>", f'    <link href="{x(u, QUOT)}"/>', f"    <id>{x(u)}</id>", f"    <updated>{iso(d)}</updated>"]
            if s:
                out.append(f"    <summary>{x(s)}</summary>")
            out.append("  </entry>")
        out.append("</feed>")
    xml = "\n".join(out) + "\n"
    DET.fromstring(xml.encode("utf-8"))
    return rep(p, {"answer": f"{p['format'].upper()} feed with {len(items)} post(s)", "posts": len(items), "format": p["format"], "newest": latest.strftime("%Y-%m-%d"), "feedXml": xml}, limits)
