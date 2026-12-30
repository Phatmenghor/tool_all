"""Builds the master verification workbook from evidence files only. Rerun at any time.

Test status (automated, manual, overall) comes from docs/report/control/test-evidence.json; refresh it first with
`node scripts/report/export-test-evidence.mjs`. Manual results belong to the owner (admin Tools table) and are
NOT_TESTED here; browser and visual checks are DEFERRED TO OWNER and never counted as passed.
Inputs (docs/report/): control/test-evidence.json, inventory.jsonl, results/ui-<variant>.jsonl, bugs.csv, security.csv, testruns.csv.
A tool is never PASS overall on a smoke sweep alone: functional depth and UI review are tracked separately.
Run with a Python that has openpyxl (the Codex runtime bundles one, see scripts/report/build.sh).
"""
import collections
import csv
import json
import pathlib
import datetime

from openpyxl import Workbook
from openpyxl.chart import BarChart, PieChart, Reference
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo

ROOT = pathlib.Path(__file__).resolve().parents[2]
REPORT = ROOT / "docs/report"
VARIANTS = ["desktop-en-light", "desktop-kh-dark", "phone-en-dark", "phone-kh-light"]
EXTRA_VARIANTS = ["tablet-en-light", "tablet-kh-dark"]
NT = "NOT TESTED"
FILLS = {"PASS": "C6EFCE", "FAIL": "FFC7CE", "BLOCKED": "FFEB9C", NT: "EDEDED", "IN PROGRESS": "DDEBF7", "PENDING": "FFF2CC", "NOT APPLICABLE": "F2F2F2",
         "PASSED": "C6EFCE", "FAILED": "FFC7CE", "PARTIAL": "FFEB9C", "NOT_TESTED": "EDEDED", "MANUAL_PENDING": "FFF2CC",
         "FULLY_VERIFIED": "C6EFCE", "DEFERRED TO OWNER": "DDEBF7"}


def jsonl(path):
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def rows_csv(name):
    path = REPORT / name
    if not path.exists():
        return []
    with path.open(newline="") as handle:
        return list(csv.DictReader(handle))


def safe(value):
    # Spreadsheet formula injection guard for text that comes from tool output.
    return "'" + value if isinstance(value, str) and value[:1] in "=+-@" else value


def sheet(wb, title, header, rows, widths=None):
    ws = wb.create_sheet(title[:31])
    ws.append(header)
    for row in rows:
        ws.append([safe(v) for v in row])
    if not rows:
        ws.append(["No evidence recorded yet (" + NT + ")"] + [""] * (len(header) - 1))
    ref = f"A1:{get_column_letter(len(header))}{ws.max_row}"
    table = Table(displayName="t" + "".join(c for c in title if c.isalnum()), ref=ref)
    table.tableStyleInfo = TableStyleInfo(name="TableStyleMedium2", showRowStripes=True)
    ws.add_table(table)
    ws.freeze_panes = "B2"
    for i, name in enumerate(header, 1):
        ws.column_dimensions[get_column_letter(i)].width = (widths or {}).get(name, max(12, min(30, len(name) + 4)))
    for status, color in FILLS.items():
        ws.conditional_formatting.add(ref, CellIsRule(operator="equal", formula=[f'"{status}"'], fill=PatternFill("solid", fgColor=color)))
    return ws


inventory = jsonl(REPORT / "inventory.jsonl")
ui = {v: {r["slug"]: r for r in jsonl(REPORT / f"results/ui-{v}.jsonl")} for v in VARIANTS + EXTRA_VARIANTS}
for results in ui.values():
    for row in results.values():
        # A placeholder host in a network tool's sample cannot resolve: the live request is unverified, not broken.
        if row["status"] == "FAIL" and "ERR_NAME_NOT_RESOLVED" in row["note"]:
            row["status"] = "BLOCKED"
bugs = rows_csv("bugs.csv")
security = rows_csv("security.csv")
runs = rows_csv("testruns.csv")
public = [t for t in inventory if t["public"]]
# Known-answer tests of the engines (not the UI), one row per tool, written by the accuracy workers.
accuracy = {}
# Which AI tested each tool: from the report file names, so it stays after the task is released.
tested_by = {}
# By name, case kept, so the newer lower-case reports win on Windows as they do on macOS.
for part in sorted((ROOT / "docs/parallel/reports").glob("*-tools.csv"), key=lambda p: p.name):
    ai = "Codex" if part.name.startswith(("codex", "K")) else "Gemini" if part.name.startswith("antigravity") else "Claude"
    with part.open(newline="", encoding="utf-8-sig", errors="replace") as handle:
        rows = csv.DictReader(handle)
        if not {"slug", "verdict"} <= set(rows.fieldnames or []):
            print(f"warning: {part.name} has no slug/verdict header row, skipped (the evidence export skips it too)")
            continue
        for r in rows:
            accuracy[r["slug"]] = r
            tested_by.setdefault(r["slug"], {})[ai] = r["verdict"]


def smoke(slug):
    states = [ui[v].get(slug, {}).get("status", NT) for v in VARIANTS]
    if "FAIL" in states:
        return "FAIL"
    if "BLOCKED" in states:
        return "BLOCKED"
    return "PASS" if all(s == "PASS" for s in states) else NT


import subprocess

PENDING = "PENDING"
COMMIT = subprocess.run(["git", "-C", str(ROOT), "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()
visual = [r for f in sorted((REPORT / "visual").glob("*.csv")) for r in csv.DictReader(f.open(newline=""))]
by_tool = collections.defaultdict(list)
# Screens are captured as "phone"; the report's column is "Mobile".
for r in visual:
    if r.get("viewport") == "phone":
        r["viewport"] = "mobile"
# The latest review of each screen stands: a FAIL that was fixed and reviewed again no longer blocks (the rows stay in the sheet).
newest = {}
for r in visual:
    newest[(r["slug"], r.get("viewport", ""), r.get("locale", ""), r.get("theme", ""))] = r
for r in sorted(newest.values(), key=lambda r: r.get("date", "")):
    by_tool[r["slug"]].append(r)
# Screen checks no automated run can decide, recorded per tool with what was done and seen (docs/report/acceptance/*.csv).
REVIEWED = ("On-screen output correctness", "Input validation", "Accessibility")
accepted = {}
for f in sorted((REPORT / "acceptance").glob("*.csv")):
    for r in csv.DictReader(f.open(newline="", encoding="utf-8")):
        if r["check"] in REVIEWED and r["verdict"] in ("PASS", "FAIL", "NOT APPLICABLE") and r.get("evidence", "").strip():
            accepted[(r["slug"], r["check"])] = r


def worst(states, empty=NT):
    if not states:
        return empty
    for s in ("FAIL", "BLOCKED", "IN PROGRESS"):
        if s in states:
            return s
    return "PASS" if all(s in ("PASS", "NOT APPLICABLE") for s in states) else PENDING


def seen(slug, key, value):
    rows = [r["verdict"] for r in by_tool.get(slug, []) if r.get(key, "").startswith(value)]
    return worst(rows)


def smoke(slug):
    return worst([ui[v].get(slug, {}).get("status", NT) for v in VARIANTS])


# Tools with the same signature share layout and controls. A representative review is information, never a PASS for the others.
signature = {}
for results in ui.values():
    for slug, row in results.items():
        if row.get("signature"):
            signature.setdefault(slug, row["signature"])
names = {s: f"L{i:03d}" for i, s in enumerate(sorted(set(signature.values())), 1)}
reviewed_groups = collections.defaultdict(set)
for r in visual:
    if r["slug"] in signature:
        reviewed_groups[names[signature[r["slug"]]]].add(r["verdict"])

HEADER = ["Tool ID", "Tool name", "Category", "Subcategory", "Group", "Tool URL", "Availability",
          "Backend testing", "Frontend testing", "Engine correctness", "Real browser execution", "On-screen output correctness",
          "Desktop UI", "Tablet UI", "Mobile UI", "English", "Khmer", "Light mode", "Dark mode", "Visual review",
          "Input validation", "Copy and download", "Accessibility", "Performance", "Console errors", "Bugs",
          "Bug fix status", "Retest", "Original issues", "Screenshot evidence", "Layout group", "Group representative verdict", "Test log", "Worker", "Commit tested", "Last verified",
          "Screen check status", "Remaining actions and notes", "Functional approval",
          "Automated status", "Manual status", "Overall status"]
CHECKS = HEADER[9:23]
# Every failure ever recorded stays visible, also after it was fixed and retested.
first_failures = collections.defaultdict(list)
for folder in ("results-before-final", "results"):
    for path in sorted((REPORT / folder).glob("ui-*.jsonl")):
        for line in path.read_text().splitlines():
            row = json.loads(line)
            if row["status"] == "FAIL":
                first_failures[row["slug"]].append(f"{row['variant']}: {row['note'][:120]}")
tool_rows = []
for t in inventory:
    slug = t["slug"]
    engine = accuracy.get(slug, {}).get("verdict", NT)
    browser = smoke(slug)
    results = [ui[v][slug] for v in VARIANTS if slug in ui[v]]
    notes = "; ".join(f"{r['variant']}: {r['note']}" for r in results if r.get("note"))
    measured = [r for r in results if "perf" in r]  # rows from the runner that records requests, actions and timing
    console = "FAIL" if any(r["errors"] or r["requests"] for r in measured) else ("PASS" if measured else NT)
    states = [s for r in measured for n, s in r["actions"].items() if n != "empty"]
    copy_download = "FAIL" if "FAIL" in states else "PASS" if states else NT
    validation = "FAIL" if any(r["actions"].get("empty") == "FAIL" for r in measured) else PENDING
    access = "FAIL" if any(r.get("a11y") or r.get("contrast") for r in measured) else PENDING  # keyboard and screen reader use not covered
    timing = [r["perf"] for r in measured if "loadMs" in r["perf"]]
    speed = (f"load {max(p['loadMs'] for p in timing)} ms, run {max(p.get('runMs', 0) for p in timing)} ms (slowest variant)"
             if timing else NT)
    checks = [engine, browser, NT, seen(slug, "viewport", "desktop"), seen(slug, "viewport", "tablet"), seen(slug, "viewport", "mobile"),
              seen(slug, "locale", "en"), seen(slug, "locale", "kh"), seen(slug, "theme", "light"), seen(slug, "theme", "dark"),
              worst([r["verdict"] for r in by_tool.get(slug, [])]), validation, copy_download, access]
    for name in REVIEWED:
        row = accepted.get((slug, name))
        at = HEADER.index(name) - 9
        if row and checks[at] != "FAIL":
            checks[at] = row["verdict"]
    bug = [b for b in bugs if slug in b.get("Description", "") or slug in b.get("Feature", "")]
    original = "; ".join(sorted(set(first_failures.get(slug, []))))[:500]
    overall = "FAIL" if "FAIL" in checks else "BLOCKED" if "BLOCKED" in checks else (
        "PASS" if all(c in ("PASS", "NOT APPLICABLE") for c in checks) else
        "IN PROGRESS" if any(c == "PASS" for c in checks) else PENDING)
    todo = ", ".join(name for name, c in zip(CHECKS, checks) if c not in ("PASS", "NOT APPLICABLE"))
    tool_rows.append([
        t["code"], t["name"], t["category"], t["subcategory"], t["group"] or "", f"/{slug}",
        "public" if t["public"] else "not public", NT, "PASS" if engine == "PASS" else NT, *checks, speed, console,
        ", ".join(b.get("Bug ID", "") for b in bug), worst([b.get("Status", "") for b in bug], ""), "", original,
        "; ".join([r["screenshot"] for r in by_tool.get(slug, [])[:4]] or [p for row in results[:1] for p in row.get("shots", [])]), names.get(signature.get(slug), ""), worst(list(reviewed_groups.get(names.get(signature.get(slug), ""), [])), ""),
        "docs/report/results/" if results else "",
        accuracy.get(slug, {}).get("note", "")[:0] or ", ".join(sorted({r.get("worker", "") for r in by_tool.get(slug, [])} - {""})),
        "", max((r.get("at", "") for r in results), default=""), overall,
        ("Open: " + todo if todo else "") + (" | " + notes if notes else "")])

col = lambda name: HEADER.index(name)

# Functional approval (user instruction, 2026-12-28): correct output, a sample that runs, checked input and Khmer text,
# recorded apart from visual review. Sweep evidence: docs/report/functional/*.jsonl.
functional = {}
for path in sorted((REPORT / "functional").glob("*.jsonl")):
    for line in path.read_text(encoding="utf-8").splitlines():
        row = json.loads(line)
        functional[row["slug"]] = row


def functional_verdict(slug, row):
    f = functional.get(slug, {})
    ran = f.get("execution") == "PASS" or (f.get("execution") != "FAIL" and row[col("Real browser execution")] == "PASS")
    parts = [row[col("Engine correctness")], f.get("validation", NT), f.get("translation", NT)]
    # A reviewer who saw a problem on screen outranks the sweep: bad input handling, or English on a Khmer page.
    seen_failing = row[col("Input validation")] == "FAIL" or any(
        v["verdict"] == "FAIL" and v.get("locale") == "kh" and ("Khmer" in v.get("note", "") or "English" in v.get("note", ""))
        for v in by_tool.get(slug, []))
    if "FAIL" in parts or f.get("execution") == "FAIL" or row[col("Real browser execution")] == "FAIL" or seen_failing:
        return "FAIL"
    return "APPROVED" if ran and all(p == "PASS" for p in parts) else NT


for t, r in zip(inventory, tool_rows):
    r.append(functional_verdict(t["slug"], r))

# Same rule as the backend (features/testing/component/TestStatusRules.java), with no retest flag in a fresh report.
def overall_status(automated, manual):
    both = (automated, manual)
    for state in ("FAILED", "BLOCKED"):
        if state in both:
            return state
    if "RETEST_REQUIRED" in both:
        return "RETEST_REQUIRED"
    if both == ("PASSED", "PASSED"):
        return "FULLY_VERIFIED"
    if "PARTIAL" in both:
        return "PARTIAL"
    return "MANUAL_PENDING" if both == ("PASSED", "NOT_TESTED") else "PENDING"


evidence_file = REPORT / "control/test-evidence.json"
if not evidence_file.exists():
    raise SystemExit("Missing test-evidence.json: run node scripts/report/export-test-evidence.mjs first")
evidence_data = json.loads(evidence_file.read_text(encoding="utf-8"))
evidence = {t["slug"]: t for t in evidence_data["tools"]}
MANUAL = "NOT_TESTED"  # the owner records manual results in the admin table; engineering never fills them in
for t, r in zip(inventory, tool_rows):
    automated_status = evidence.get(t["slug"], {}).get("status", "NOT_TESTED")
    r.extend([automated_status, MANUAL, overall_status(automated_status, MANUAL)])

# The admin dashboard reads this file: same rows as the workbook, so the two cannot disagree.
CONTROL = REPORT / "control"
queued = set((CONTROL / "queue.txt").read_text().split()) if (CONTROL / "queue.txt").exists() else set()
dash = []
for t, r in zip(inventory, tool_rows):
    slug = t["slug"]
    latest = {v: ui[v][slug] for v in VARIANTS + EXTRA_VARIANTS if slug in ui[v]}
    failed = [v for v, row in latest.items() if row["status"] == "FAIL"]
    automated = ("FAIL" if failed else "PENDING" if not latest else
                 "IN PROGRESS" if len(latest) < 6 else
                 "PASS" if all(row["status"] == "PASS" for row in latest.values()) else "NOT TESTED")
    stage = ("RETESTING" if slug in queued else "VERIFIED" if r[col("Screen check status")] == "PASS" else
             "FAILED" if r[col("Screen check status")] == "FAIL" else "TESTING" if automated == "IN PROGRESS" else
             "VISUAL REVIEW" if automated == "PASS" and r[col("Engine correctness")] == "PASS" else "PENDING")
    checks = [r[col(n)] for n in CHECKS]
    fixers = {f["owner"] for f in (json.loads((REPORT / "fixes.json").read_text()) if (REPORT / "fixes.json").exists() else []) if slug in f["slugs"]}
    reviews_by = [v.get("reviewer") for v in by_tool.get(slug, [])] + [accepted.get((slug, n), {}).get("worker") for n in REVIEWED]
    if stage == "VERIFIED" and any(who and who not in fixers for who in reviews_by):
        stage = "APPROVED"
    approval = r[col("Functional approval")]
    if approval == "APPROVED":
        stage = "APPROVED"
    elif approval == "FAIL":
        stage = "FAILED"
    tests = tested_by.get(slug, {})
    reviews = by_tool.get(slug, [])
    reviewers = [(v.get("reviewer") or v.get("worker") or "Claude").title() for v in reviews]
    if reviews:
        last = f"{reviewers[-1]}: visual {reviews[-1]['verdict']}"
    elif tests:
        who = "Gemini" if "Gemini" in tests else next(iter(tests))
        last = f"{who}: output {tests[who]}"
    else:
        last = f"Browser: {automated}" if latest else ""
    dash.append({
        "ai": sorted(set(tests) | set(reviewers)), "lastAction": last,
        "slug": slug, "name": t["name"], "category": t["category"], "subcategory": t["subcategory"], "public": bool(t["public"]),
        "found": len({i.split(":")[0] for i in r[col("Original issues")].split("; ") if i}),
        "open": len(failed),
        "stage": stage, "functional": approval, "automated": automated, "visual": r[col("Visual review")],
        "percent": round(100 * sum(c in ("PASS", "NOT APPLICABLE") for c in checks) / len(checks)),
        "checks": dict(zip(CHECKS, checks)), "issues": r[col("Original issues")], "performance": r[col("Performance")],
        "worker": r[col("Worker")], "lastTested": r[col("Last verified")],
        "variants": {v: {"status": row["status"], "note": row.get("note", ""), "shots": row.get("shots", []),
                         "actions": row.get("actions", {})} for v, row in latest.items()},
    })
(REPORT / "status").mkdir(exist_ok=True)
tmp = REPORT / "status/status.tmp"
tmp.write_text(json.dumps({"generated": datetime.datetime.now().isoformat(timespec="seconds"), "commit": COMMIT,
                           "paused": (CONTROL / "sweep.pause").exists(), "queued": len(queued), "tools": dash}, separators=(",", ":")))
tmp.replace(REPORT / "status/status.json")
pick = lambda names, rows=tool_rows: [[r[col(n)] for n in names] for r in rows]
ID = ["Tool name", "Category", "Subcategory", "Tool URL"]

wb = Workbook()
wb.remove(wb.active)
summary = wb.create_sheet("Summary Dashboard")
status_header = ["Tool ID", *ID, "Automated status", "Manual status", "Overall status"]
status_rows = [[*r_, evidence.get(t["slug"], {}).get("source", ""), evidence.get(t["slug"], {}).get("testedAt") or "",
                evidence.get(t["slug"], {}).get("note", "")] for t, r_ in zip(inventory, pick(status_header))]
sheet(wb, "Test Status", status_header + ["Automated evidence source", "Automated tested at", "Automated note"], status_rows,
      {"Tool name": 40, "Tool URL": 44, "Automated status": 18, "Manual status": 16, "Overall status": 20,
       "Automated evidence source": 50, "Automated note": 80})

# Browser and visual checks: left to the owner. Past sweep or review rows elsewhere in the workbook are history only.
DEFERRED = "DEFERRED TO OWNER"
queue = ROOT / ".ai/work/tasks/QUEUE.tsv"  # local file: absent on a fresh clone
tasks = list(csv.DictReader(queue.open(encoding="utf-8"), delimiter="\t")) if queue.exists() else []
deferred_rows = [["Check", name, DEFERRED, len(tool_rows), ""] for name in (
    "Real browser execution", "On-screen output correctness", "Desktop, tablet and mobile layout", "Light and dark mode",
    "Visual review and screenshots", "Accessibility in a real browser", "Manual review in the admin Tools table")]
deferred_rows += [["Task", t["id"], DEFERRED, "", t["title"]] for t in tasks if t["status"] == "deferred"]
deferred_rows += [["Tool", r_[col("Tool name")], DEFERRED, 1, f"{r_[col('Tool URL')]}: only browser-run evidence exists"]
                  for t, r_ in zip(inventory, tool_rows)
                  if evidence.get(t["slug"], {}).get("note", "").startswith("browser-run evidence only")]
sheet(wb, "Deferred to Owner", ["Kind", "Item", "State", "Tools affected", "Detail"], deferred_rows,
      {"Item": 44, "State": 22, "Detail": 110})
sheet(wb, "All Tools Inventory", HEADER, tool_rows, {"Tool name": 40, "Tool URL": 44, "Remaining actions and notes": 80})

groups = collections.defaultdict(list)
for r in tool_rows:
    groups[(r[col("Category")], r[col("Subcategory")])].append(r)
cat_rows = []
for i, ((cat, sub), rows) in enumerate(sorted(groups.items()), 2):
    c = collections.Counter(r[col("Automated status")] for r in rows)
    cat_rows.append([cat, sub, len(rows), c["PASSED"], c["FAILED"], c["PARTIAL"], c["BLOCKED"], c["NOT_TESTED"],
                     sum(r[col("Manual status")] != "NOT_TESTED" for r in rows),
                     sum(r[col("Overall status")] == "FULLY_VERIFIED" for r in rows), f"=IFERROR(D{i}/C{i},0)"])
ws = sheet(wb, "Category Progress", ["Category", "Subcategory", "Tools", "Automated passed", "Automated failed",
           "Automated partial", "Automated blocked", "Automated not tested", "Manual reviewed", "Fully verified",
           "Automated %"], cat_rows, {"Category": 24, "Subcategory": 32})
for cell in ws["K"][1:]:
    cell.number_format = "0.0%"

sheet(wb, "Functional Correctness", ID + ["Verdict", "Independent oracle", "Note"],
      [[*pick(ID, [r])[0], accuracy.get(r[5][1:], {}).get("verdict", NT), accuracy.get(r[5][1:], {}).get("oracle", ""),
        accuracy.get(r[5][1:], {}).get("note", "")] for r in tool_rows], {"Tool name": 40, "Independent oracle": 40, "Note": 60})
sheet(wb, "Browser History (not counted)", ["Tool", "Variant", "Result", "Actual", "Tested at", "Evidence"],
      [[s, v, r["status"], r["note"], r["at"], f"docs/report/results/ui-{v}.jsonl"] for v in VARIANTS for s, r in ui[v].items()],
      {"Tool": 44, "Actual": 70})
vis_header = ["slug", "viewport", "locale", "theme", "verdict", "screenshot", "note", "commit", "date"]
sheet(wb, "UI UX Visual Review", vis_header, [[r.get(h, "") for h in vis_header] for r in visual], {"slug": 40, "screenshot": 60, "note": 60})
sheet(wb, "Responsive Testing", ID + ["Desktop UI", "Tablet UI", "Mobile UI"], pick(ID + ["Desktop UI", "Tablet UI", "Mobile UI"]), {"Tool name": 40})
sheet(wb, "Translation Testing", ID + ["English", "Khmer"], pick(ID + ["English", "Khmer"]), {"Tool name": 40})


def from_csv(title, rows, header, widths):
    sheet(wb, title, header, [[r.get(h, "") for h in header] for r in rows], widths)


from_csv("Security Testing", security, ["Finding ID", "Feature", "Severity", "Issue", "Fix", "Retest", "Status"],
         {"Issue": 70, "Fix": 60})
sheet(wb, "Performance Testing", ID + ["Performance"], pick(ID + ["Performance"]), {"Tool name": 40, "Performance": 50})
from_csv("Bugs and Issues", bugs, ["Bug ID", "Feature", "Severity", "Description", "Root cause", "Fix", "Status"],
         {"Description": 70, "Root cause": 40, "Fix": 50})
from_csv("Retest Results", bugs, ["Bug ID", "Feature", "Retest", "Review", "Status"], {"Retest": 70})
workers = collections.Counter()
# By name, case kept, so the newer lower-case reports win on Windows as they do on macOS.
for part in sorted((ROOT / "docs/parallel/reports").glob("*-tools.csv"), key=lambda p: p.name):
    with part.open(newline="", encoding="utf-8-sig", errors="replace") as handle:
        for r in csv.DictReader(handle):
            if r.get("slug") and r.get("verdict"):
                workers[(part.name.split("-")[0], r["verdict"])] += 1
sheet(wb, "Worker Progress", ["Task or worker", "Owner", "Status", "Detail"],
      [[t["id"], t["owner"], t["status"], t["title"] + " | " + t["note"]] for t in tasks]
      + [[w, "", v, f"{n} tools"] for (w, v), n in sorted(workers.items())], {"Detail": 110})
from_csv("Test Evidence", runs, ["Suite", "Result", "Passed", "Failed", "When", "Evidence"], {"Suite": 40, "Evidence": 60})

history = REPORT / "history.csv"
overall = collections.Counter(r[col("Screen check status")] for r in tool_rows)
entry = [datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), COMMIT, len(tool_rows), overall["PASS"], overall["FAIL"],
         sum(r[col("Engine correctness")] == "PASS" for r in tool_rows), len(visual)]
with history.open("a", newline="") as handle:
    w = csv.writer(handle)
    if handle.tell() == 0:
        w.writerow(["When", "Commit", "Tools", "Complete", "Failed", "Engine PASS", "Visual reviews"])
    w.writerow(entry)
with history.open(newline="") as handle:
    hist = list(csv.reader(handle))
sheet(wb, "Verification History", hist[0], hist[1:], {"When": 20})

total = len(tool_rows)
tally = lambda name: collections.Counter(r[col(name)] for r in tool_rows)
automated_count, manual_count, overall_count = tally("Automated status"), tally("Manual status"), tally("Overall status")
reviewed = total - manual_count["NOT_TESTED"]
open_tasks = [t["id"] for t in tasks if t["status"] not in ("done", "deferred")]
share = lambda n: n / total if total else 0
percent_rows = []


def line(label, value, percent=False):
    summary.append([label, value])
    if percent:
        summary.cell(summary.max_row, 2).number_format = "0.00%"
    if label.isupper():
        summary.cell(summary.max_row, 1).font = Font(bold=True)


summary.append(["Measure", "Value"])
line("Generated", entry[0])
line("Commit", COMMIT)
line("Evidence generated", evidence_data.get("generatedAt", ""))
line("Total tools", total)
line("ENGINEERING COMPLETION", "")
line("Engineering completion (tools with an automated PASS)", share(automated_count["PASSED"]), True)
for state in ("PASSED", "FAILED", "PARTIAL", "BLOCKED", "NOT_TESTED"):
    line(f"Automated {state}", automated_count[state])
line("Engineering tasks not yet done (excluding deferred)", len(open_tasks))
line("Open task IDs", ", ".join(open_tasks))
line("OWNER MANUAL REVIEW", "")
line("Owner manual review completion", share(reviewed), True)
line("Manually reviewed", reviewed)
line("Manual NOT_TESTED", manual_count["NOT_TESTED"])
line("FULLY VERIFIED (automated AND manual PASSED)", "")
line("Fully verified completion", share(overall_count["FULLY_VERIFIED"]), True)
overall_first = summary.max_row + 1
for state in ("FULLY_VERIFIED", "MANUAL_PENDING", "FAILED", "PARTIAL", "BLOCKED", "PENDING", "RETEST_REQUIRED"):
    line(f"Overall {state}", overall_count[state])
overall_last = summary.max_row
line("NOT COUNTED AS PASSED", "")
line("Deferred to owner (browser and visual checks)", "DEFERRED TO OWNER, see sheet 'Deferred to Owner'")
line("Manual column", "Snapshot: not read from the live database; the admin Tools table holds the owner's results")
line("Bugs recorded", len(bugs))
summary.column_dimensions["A"].width = 55
summary.column_dimensions["B"].width = 90
for cell in summary[1]:
    cell.font = Font(bold=True)
for row in summary.iter_rows(min_row=2):
    row[1].alignment = Alignment(horizontal="left", wrap_text=True)
pie = PieChart()
pie.title = "Overall status"
pie.add_data(Reference(summary, min_col=2, min_row=overall_first, max_row=overall_last))
pie.set_categories(Reference(summary, min_col=1, min_row=overall_first, max_row=overall_last))
summary.add_chart(pie, "D2")

out = REPORT / "ShadowTools_Full_Project_Verification_Report.xlsx"
# Written beside the report and moved over it, retrying: Windows refuses while the app or Excel has it open.
import os, time
wb.save(f"{out}.tmp")
for attempt in range(10):
    try:
        os.replace(f"{out}.tmp", out)
        break
    except OSError:
        if attempt == 9:
            raise
        time.sleep(3)
print(out, f"tools={total}", "automated", dict(automated_count), "overall", dict(overall_count))
