#!/usr/bin/env python3
"""Builds catalog/categories.json and catalog/tools.json (single machine-readable source of truth) from the
human-maintained SHADOWTOOLS_*_CATALOG.md files, merged with scripts/pdf_tool_details.py. Fails loudly on any
count mismatch so the 15 categories / 310 tools invariant cannot silently drift."""
import json, re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from pdf_tool_details import D as PDF_DETAILS

EXPECTED = {"cat_pdf": 25, "cat_image": 25, "cat_ai": 30, "cat_dev": 35, "cat_calc": 25, "cat_seo": 20, "cat_text": 25, "cat_qr": 12,
            "cat_audio": 15, "cat_video": 15, "cat_edu": 20, "cat_biz": 20, "cat_datetime": 12, "cat_security": 15, "cat_color": 16}
cells = lambda line: [c.replace("`", "").strip() for c in line.strip().strip("|").split("|")]

def categories():
    out = []
    for line in (ROOT / "SHADOWTOOLS_CATEGORY_CATALOG.md").read_text().splitlines():
        if re.match(r"\|\s*\d\d\s*\|", line):
            c = cells(line)
            out.append(dict(id=c[1], order=int(c[0]), name=c[2], slug=c[3], icon=c[4], status=c[5], plannedTools=int(c[6]),
                            seoTitle=c[8].replace("\\|", "|")))
    return out

def tools(cat_by_id):
    res, cur = [], None
    for line in (ROOT / "SHADOWTOOLS_TOOL_CATALOG.md").read_text().splitlines():
        m = re.match(r"## \d\d\. .*?\(`(cat_\w+)`", line)
        if m:
            cur = m.group(1); continue
        if cur and re.match(r"\|\s*\d+\s*\|\s*`", line):
            c = cells(line)
            strategy = c[4]
            engine = re.search(r"\((.*)\)", strategy)
            res.append(dict(id=c[1], categoryId=cur, name=c[2], slug=c[3], strategy=re.sub(r"\s*\(.*\)", "", strategy).strip(),
                            engine=engine.group(1) if engine else None, tier=c[5],
                            limitations=c[7] if len(c) > 7 else None))
    return res

# Honest implementation status. Only tools whose processing exists in shadowtools-worker (and is covered by its pytest suite)
# are IMPLEMENTED; Office conversions need LibreOffice, which could not be verified on the development machine => BLOCKED.
BLOCKED = {"word-to-pdf", "excel-to-pdf", "powerpoint-to-pdf"}

PDF_INTRO = ("PDF is the format people trust for sharing finished documents, which also makes it awkward to change. ShadowTools PDF tools cover the "
             "everyday jobs: joining and splitting files, reordering or removing pages, shrinking size for email, adding page numbers or a watermark, "
             "protecting or unlocking a file you own, and converting between PDF, images, Word, Excel and PowerPoint. Files are checked, processed in "
             "isolation and deleted automatically shortly after your result is ready. Where a conversion cannot be perfect (for example scanned PDFs "
             "or complex layouts) the tool page says so before you start.")


def seo_for(t, detailed):
    name = t["name"]
    if detailed:
        desc = (t["shortDescription"].rstrip(".") + ". Free to use, no sign-up for typical files; results are deleted automatically.")
    else:
        desc = f"{name} is planned for ShadowTools and is not available yet."
    desc = desc if len(desc) <= 158 else desc[:155].rstrip() + "..."
    words = [w for w in re.split(r"[^a-z0-9]+", (name + " " + t["slug"]).lower()) if len(w) > 1]
    kw = list(dict.fromkeys([name.lower(), name.lower() + " online", name.lower() + " free"] + words))[:8]
    return f"{name} Online - Free & Secure | ShadowTools", desc, ", ".join(kw)


def main():
    cats = categories(); by_id = {c["id"]: c for c in cats}
    ts = tools(by_id)
    assert len(cats) == 15, f"expected 15 categories, got {len(cats)}"
    counts = {}
    for t in ts: counts[t["categoryId"]] = counts.get(t["categoryId"], 0) + 1
    assert counts == EXPECTED, f"tool counts differ: {counts}"
    assert len(ts) == 310
    assert len({t['id'] for t in ts}) == 310 and len({(t['categoryId'], t['slug']) for t in ts}) == 310, "duplicate id/slug"
    assert len({t['slug'] for t in ts}) == 310, "tool slugs must be globally unique (jobs address tools by slug)"
    pdf_slugs = {t["slug"] for t in ts if t["categoryId"] == "cat_pdf"}
    assert pdf_slugs == set(PDF_DETAILS), f"PDF detail mismatch: {pdf_slugs ^ set(PDF_DETAILS)}"
    pdf_order = [t["slug"] for t in ts if t["categoryId"] == "cat_pdf"]
    for i, t in enumerate(ts):
        t["categorySlug"] = by_id[t["categoryId"]]["slug"]
        t["sortOrder"] = i
        t["version"] = "1.0.0"
        t["status"] = "PLANNED"
        t["premium"] = t["tier"] in ("PRO", "BUSINESS")
        d = PDF_DETAILS.get(t["slug"]) if t["categoryId"] == "cat_pdf" else None
        if d:
            t.update(shortDescription=d["desc"], files=d["files"], options=d["options"], output=d["out"], howTo=d["steps"], faq=d["faq"],
                     requires=d.get("needs"), **({"limitations": d["limit"]} if d.get("limit") else {}), extraFile=d.get("extra_file"), status="BLOCKED" if t["slug"] in BLOCKED else "IMPLEMENTED",
                     related=[s for s in pdf_order if s != t["slug"]][:0])
    for t in ts:
        t["seoTitle"], t["seoDescription"], t["keywords"] = seo_for(t, "shortDescription" in t)
        if t["slug"] in ("merge-pdf", "compress-pdf", "pdf-to-word", "pdf-to-jpg", "split-pdf", "jpg-to-pdf"):
            t["featured"] = True
    for c in cats:
        c["description"] = c["seoTitle"].split("|")[0].strip()
        c["seoDescription"] = f"{c['name']} on ShadowTools: " + ("free online tools that run on our secure servers." if c["status"] == "ACTIVE" else "planned tools, coming soon.")
        c["introContent"] = PDF_INTRO if c["id"] == "cat_pdf" else None
    # related tools: the 4 nearest neighbours in the same category (deterministic)
    by_cat = {}
    for t in ts: by_cat.setdefault(t["categoryId"], []).append(t)
    for lst in by_cat.values():
        for i, t in enumerate(lst):
            t["related"] = [lst[(i + k) % len(lst)]["slug"] for k in (1, 2, 3, -1) if lst[(i + k) % len(lst)]["slug"] != t["slug"]][:4]
    (ROOT / "catalog").mkdir(exist_ok=True)
    (ROOT / "catalog" / "categories.json").write_text(json.dumps(cats, indent=2, ensure_ascii=False) + "\n")
    (ROOT / "catalog" / "tools.json").write_text(json.dumps(ts, indent=2, ensure_ascii=False) + "\n")
    print(f"OK: {len(cats)} categories, {len(ts)} tools ({len(PDF_DETAILS)} with full PDF definitions)")

if __name__ == "__main__":
    main()
