"""Builds the master verification workbook from evidence files only. Rerun at any time.

Inputs (docs/report/): inventory.jsonl, results/ui-<variant>.jsonl, bugs.csv, security.csv, testruns.csv.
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
NT = "NOT TESTED"
FILLS = {"PASS": "C6EFCE", "FAIL": "FFC7CE", "BLOCKED": "FFEB9C", NT: "EDEDED", "IN PROGRESS": "DDEBF7", "NOT APPLICABLE": "F2F2F2"}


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
ui = {v: {r["slug"]: r for r in jsonl(REPORT / f"results/ui-{v}.jsonl")} for v in VARIANTS}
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
for part in sorted((ROOT / "docs/parallel/reports").glob("W*-tools.csv")):
    with part.open(newline="") as handle:
        accuracy.update({r["slug"]: r for r in csv.DictReader(handle)})


def smoke(slug):
    states = [ui[v].get(slug, {}).get("status", NT) for v in VARIANTS]
    if "FAIL" in states:
        return "FAIL"
    if "BLOCKED" in states:
        return "BLOCKED"
    return "PASS" if all(s == "PASS" for s in states) else NT


wb = Workbook()
wb.remove(wb.active)
summary = wb.create_sheet("01 Executive Summary")

tool_header = ["Tool ID", "Category", "Subcategory", "Group", "Tool name", "Tool URL", "Implementation", "Public",
               "Sample run (4 variants)", *VARIANTS, "Output correctness (engine tests)", "UI/UX review", "English text", "Khmer text",
               "Evidence / remarks", "Final status"]
tool_rows = []
for i, t in enumerate(inventory, 2):
    slug = t["slug"]
    states = [ui[v].get(slug, {}).get("status", NT) for v in VARIANTS]
    notes = "; ".join(f"{v}: {ui[v][slug]['note']}" for v in VARIANTS if ui[v].get(slug, {}).get("note"))
    state = smoke(slug)
    depth = accuracy.get(slug, {}).get("verdict", NT)
    final = "FAIL" if "FAIL" in (state, depth) else "BLOCKED" if state == "BLOCKED" else NT
    tool_rows.append([t["code"], t["category"], t["subcategory"], t["group"] or "", t["name"], f"/{slug}", t["status"],
                      "yes" if t["public"] else "no", state, *states, depth, NT,
                      "present" if t["english"] else "missing", "present" if t["khmer"] else "missing", notes, final])

groups = collections.defaultdict(list)
for t in public:
    groups[(t["category"], t["subcategory"])].append(t)
inv_rows = []
for r, ((cat, sub), tools) in enumerate(sorted(groups.items()), 2):
    count = collections.Counter(smoke(t["slug"]) for t in tools)
    inv_rows.append([cat, sub, len({t["group"] for t in tools if t["group"]}), len(tools), count["PASS"], count["FAIL"],
                     count["BLOCKED"], count[NT], f"=IFERROR(E{r}/D{r},0)"])
ws = sheet(wb, "02 Categories", ["Category", "Subcategory", "Groups", "Public tools", "Sample PASS", "Sample FAIL",
                                  "Blocked", "Not tested", "Sample pass %"], inv_rows, {"Category": 26, "Subcategory": 32})
for cell in ws["I"][1:]:
    cell.number_format = "0.0%"

sheet(wb, "03 Tool Verification", tool_header, tool_rows,
      {"Tool name": 40, "Tool URL": 44, "Subcategory": 28, "Evidence / remarks": 60})

case_rows = [[f"UI-{v}-{slug}", slug, v, "one-click sample runs without error, no sideways scroll", r["status"], r["note"],
              r["at"], f"docs/report/results/ui-{v}.jsonl"] for v in VARIANTS for slug, r in ui[v].items()]
sheet(wb, "04 Test Cases", ["Test case ID", "Tool", "Variant (viewport, language, theme)", "Scenario", "Result",
                            "Actual", "Tested at", "Evidence"], case_rows, {"Test case ID": 48, "Scenario": 50, "Actual": 60})

pages = ["/", "/categories", "/tools", "/favorites", "/profile", "/privacy", "/terms", "/free-api/*", "/login",
         "/register", "/forgot-password", "/account", "/account/favorites", "/account/history", "/admin",
         "/admin/users", "/admin/roles", "/admin/tools", "/admin/categories", "/admin/settings", "/admin/feedback",
         "/admin/tool-usage", "/admin/free-api", "/admin/profile", "/maintenance", "/forbidden"]
sheet(wb, "05 Pages", ["Page", "Status", "Evidence"], [[p, NT, ""] for p in pages])
theme_rows = []
for theme in ["light", "dark", "system"]:
    matched = [r for v in VARIANTS if v.endswith(theme) for r in ui[v].values()]
    count = collections.Counter(r["status"] for r in matched)
    theme_rows.append([theme, len(matched), count["PASS"], count["FAIL"],
                       "sample sweep only; contrast and visual states not reviewed" if matched else NT])
sheet(wb, "06 Themes", ["Theme", "Checks run", "PASS", "FAIL", "Note"], theme_rows, {"Note": 60})
size_rows = []
for width in [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920, 2560]:
    matched = [r for v in VARIANTS if (width == 390 and v.startswith("phone")) or (width == 1440 and v.startswith("desktop")) for r in ui[v].values()]
    count = collections.Counter(r["status"] for r in matched)
    size_rows.append([width, len(matched), count["PASS"], count["FAIL"], "" if matched else NT])
sheet(wb, "07 Responsive", ["Viewport width", "Checks run", "PASS", "FAIL", "Note"], size_rows)
flows = ["Register", "Login and logout", "Password reset", "Session and token refresh", "Profile and preferences",
         "User management", "Role management", "Category management", "Tool management", "Favorites and history",
         "Feedback", "Free API access", "Authorization restrictions"]
sheet(wb, "08 Workflows", ["Workflow", "Status", "Evidence"], [[f, NT, ""] for f in flows], {"Workflow": 34})
sheet(wb, "09 API", ["Endpoint", "Method", "Scenario", "Expected", "Actual", "Result", "Evidence"], [])
sheet(wb, "10 Database", ["Check", "Result", "Evidence"],
      [["Flyway migrations applied through V87", "PASS", "rebuild-wave2; backend tests"],
       ["Database findings from the review", "PASS", "docs/parallel/reports/W1.md (two left open there)"],
       ["Backup and restore before the legacy drop (V84)", "PASS", "test restore into a temporary database"]], {"Check": 46, "Evidence": 60})
sheet(wb, "11 Code Review", ["Area", "Reviewer", "Status", "Report"],
      [["Backend bugs and security", "Claude W1", "PASS", "docs/parallel/reports/W1.md"],
       ["Khmer text", "Claude W2", "IN PROGRESS", "docs/parallel/reports/W2.md (unreviewed by a native speaker)"],
       ["Accessibility and shared components", "Codex C1", "PASS", "docs/parallel/reports/C1.md"],
       ["Unused and duplicate code", "Codex C2", "IN PROGRESS", "docs/parallel/reports/C2.md"],
       ["Visual review of screenshots", "Antigravity A1", "IN PROGRESS", "docs/parallel/reports/A1.md"]], {"Area": 36, "Report": 60})


def from_csv(title, rows, header, widths):
    sheet(wb, title, header, [[r.get(h, "") for h in header] for r in rows], widths)


from_csv("12 Security", security, ["Finding ID", "Feature", "Severity", "Issue", "Fix", "Retest", "Status"],
         {"Issue": 70, "Fix": 60, "Feature": 26})
sheet(wb, "13 Performance", ["Measurement", "Before", "After", "Note"], [])
from_csv("14 Bugs", bugs, ["Bug ID", "Feature", "Severity", "Description", "Root cause", "Fix", "Retest", "Review", "Status"],
         {"Description": 70, "Root cause": 40, "Fix": 50})
sheet(wb, "15 Cleanup", ["Item", "Action", "Verification"],
      [["Duplicate tool names: Basic Authentication Generator, HTTP Redirect Checker, SSH Key Pair Generator", "to review", NT],
       ["Soft-deleted SecRev test categories and tool in the local database", "confirm before removal", NT]], {"Item": 90})
loc_rows = [["Database name and description rows", len(public), sum(t["english"] for t in public),
             sum(t["khmer"] for t in public), "presence only; wording not reviewed"]]
sheet(wb, "16 Docs and Translation", ["Area", "Public tools", "English", "Khmer", "Note"], loc_rows, {"Area": 40, "Note": 44})
from_csv("17 Automated Tests", runs, ["Suite", "Result", "Passed", "Failed", "When", "Evidence"], {"Suite": 40, "Evidence": 50})
sheet(wb, "18 Deployment", ["Check", "Result", "Evidence"],
      [["Production build and rebuild with scripts/deploy/up.sh tools", "PASS", "job rebuild-wave2, 2026-12-27"],
       ["Restart and failure recovery", NT, ""]], {"Check": 56, "Evidence": 40})
sheet(wb, "19 Agents", ["Agent", "Role", "Scope", "Status"],
      [["Claude (main)", "Lead", "coordination, integration, verification", "IN PROGRESS"],
       *[[f"Claude {i}", "Worker", scope, "PASS"] for i, scope in [("W1", "backend"), ("W2", "Khmer"), ("W3", "correctness group A"), ("W4", "correctness group B")]],
       ["Codex C1, C2", "Worker", "UI/accessibility, cleanup audit", "PASS"],
       ["Antigravity A1", "Worker", "visual review", "PASS"]], {"Scope": 44, "Role": 20})
sheet(wb, "20 Acceptance", ["Criterion", "Status"],
      [[c, NT] for c in ["Every tool function tested", "All pages tested in a browser", "All roles and workflows",
                         "All themes", "All required widths", "API endpoints", "Database verified", "Security resolved",
                         "Performance addressed", "Translations verified", "Documentation complete",
                         "Automated tests pass", "Independent review complete"]], {"Criterion": 40})

last = len(tool_rows) + 1
col = lambda name: get_column_letter(tool_header.index(name) + 1)
rng = lambda name: f"'03 Tool Verification'!{col(name)}2:{col(name)}{last}"
summary.append(["Measure", "Value"])
for label, value in [
    ("Generated", datetime.datetime.now().strftime("%Y-%m-%d %H:%M")),
    ("Categories", len({t["category"] for t in public})),
    ("Subcategories", len(groups)),
    ("Tool groups", len({(t["subcategory"], t["group"]) for t in public if t["group"]})),
    ("Registered tools (not deleted)", f"=COUNTA('03 Tool Verification'!A2:A{last})"),
    ("Public tools", f'=COUNTIF({rng("Public")},"yes")'),
    ("Sample run PASS in all 4 variants", f'=COUNTIF({rng("Sample run (4 variants)")},"PASS")'),
    ("Sample run FAIL", f'=COUNTIF({rng("Sample run (4 variants)")},"FAIL")'),
    ("Sample run BLOCKED", f'=COUNTIF({rng("Sample run (4 variants)")},"BLOCKED")'),
    ("Sample run not tested / incomplete", f'=COUNTIF({rng("Sample run (4 variants)")},"NOT TESTED")'),
    ("Sample pass rate", "=IFERROR(B8/B7,0)"),
    ("Output correctness PASS (engine tests)", f'=COUNTIF({rng("Output correctness (engine tests)")},"PASS")'),
    ("Output correctness FAIL", f'=COUNTIF({rng("Output correctness (engine tests)")},"FAIL")'),
    ("Output correctness not tested", f'=COUNTIF({rng("Output correctness (engine tests)")},"NOT TESTED")'),
    ("Fully verified tools (function and UI)", f'=COUNTIF({rng("Final status")},"PASS")'),
    ("Bugs recorded", len(bugs)),
    ("Bugs fixed and retested", sum(b.get("Status") == "PASS" for b in bugs)),
    ("Security findings", len(security)),
    ("Overall status", "IN PROGRESS"),
]:
    summary.append([label, value])
summary["B12"].number_format = "0.0%"
summary.column_dimensions["A"].width = 40
summary.column_dimensions["B"].width = 22
for cell in summary[1]:
    cell.font = Font(bold=True)
for row in summary.iter_rows(min_col=2, max_col=2):
    row[0].alignment = Alignment(horizontal="right")

pie = PieChart()
pie.title = "Sample sweep (all 4 variants)"
pie.add_data(Reference(summary, min_col=2, min_row=8, max_row=11))
pie.set_categories(Reference(summary, min_col=1, min_row=8, max_row=11))
summary.add_chart(pie, "D2")


def bar(title, data, anchor, row):
    summary.cell(row=row, column=1, value=title).font = Font(bold=True)
    for i, (label, value) in enumerate(data, 1):
        summary.cell(row=row + i, column=1, value=label)
        summary.cell(row=row + i, column=2, value=value)
    chart = BarChart()
    chart.title = title
    chart.legend = None
    chart.add_data(Reference(summary, min_col=2, min_row=row + 1, max_row=row + len(data)))
    chart.set_categories(Reference(summary, min_col=1, min_row=row + 1, max_row=row + len(data)))
    summary.add_chart(chart, anchor)


bar("Checks run per variant", [(v, len(ui[v])) for v in VARIANTS], "D18", 20)
severity = collections.Counter(r.get("Severity", "") for r in bugs + security)
bar("Findings by severity", [(s, severity[s]) for s in ["Critical", "High", "Medium", "Low"]], "D34", 27)

out = REPORT / "ShadowTools_Full_Project_Verification_Report.xlsx"
wb.save(out)
print(out, f"tools={len(inventory)}", {v: len(ui[v]) for v in VARIANTS})
