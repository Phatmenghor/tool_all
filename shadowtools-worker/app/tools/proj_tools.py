"""Category 23: Project & Productivity Tools (cat_project). 14 tools on ReportLab, CairoSVG and the standard library; no network access."""
from __future__ import annotations

import calendar
import csv as _csv
import datetime as dt
import html as _html
import io
import math
from decimal import Decimal
from statistics import NormalDist, pstdev

from reportlab.lib.pagesizes import A4, LETTER
from reportlab.pdfgen import canvas as rl

from . import file_common as fc
from . import xkit
from .acct_tools import _col, _date
from .chart_common import parse_table
from .doc_common import D, PDF_LIMITS, _BOLD, _FONT, build_pdf, hex_color, q2
from .xkit import area, binary, boolean, err, lines_of, num, rep, sel, text, tool

CAT = "project"
MM = 72 / 25.4
xkit.group_limits(CAT, {
    "plan": "Lists can hold up to 500 rows. Dates must be YYYY-MM-DD and numbers must be real numbers in a sensible range. These are planning aids: check them against your own project rules.",
    "docs": "Text boxes are limited to 5,000 lines. Documents are made on our server and deleted shortly after.",
    "print": PDF_LIMITS,
})
PAPER_OPT = sel("paper", "Paper size", "A4", [("A4", "A4"), ("LETTER", "US Letter")])


def _paper(n):
    return A4 if n == "A4" else LETTER


def _num(s, label, lo=None, hi=None) -> float:
    try:
        v = float(str(s).strip().replace(",", ""))
    except ValueError:
        raise err("INVALID_NUMBER", f"{label} must be a number, not '{str(s)[:20]}'.") from None
    if not math.isfinite(v) or (lo is not None and v < lo) or (hi is not None and v > hi):
        raise err("INVALID_NUMBER", f"{label} must be between {lo} and {hi}.")
    return v


def _split(ln, n, label, sep="|"):
    parts = [x.strip() for x in ln.split(sep)]
    if len(parts) < n:
        raise err("INVALID_LINE", f"'{ln[:40]}' needs {n} parts separated by {sep}: {label}")
    return parts


# ------------------------------------------------------------------ 1
def _hm(s: str, where: str) -> int:
    try:
        h, m = s.strip().split(":")
        h, m = int(h), int(m)
    except ValueError:
        raise err("INVALID_TIME", f"{where}: '{s[:10]}' is not a time like 09:30.") from None
    if not (0 <= h <= 24 and 0 <= m < 60):
        raise err("INVALID_TIME", f"{where}: '{s[:10]}' is not a real time.")
    return h * 60 + m


@tool(CAT, "timesheet-billable-hours-generator", "plan", "Timesheet & Billable Hours Generator", "ឧបករណ៍បង្កើតតារាងម៉ោងធ្វើការ និងម៉ោងគិតថ្លៃ",
      "Turn daily time entries into regular and overtime hours, a billable total and a timesheet as JSON, CSV or PDF.",
      "បំលែងកំណត់ត្រាម៉ោងប្រចាំថ្ងៃទៅជាម៉ោងធម្មតា និងម៉ោងបន្ថែម សរុបគិតថ្លៃ និងតារាងម៉ោងជា JSON CSV ឬ PDF។",
      [area("entries", "Entries (date | start-end | break minutes | project | billable yes/no)", "2026-03-02 | 09:00-18:00 | 60 | Website | yes\n2026-03-03 | 08:00-19:00 | 60 | Website | yes\n2026-03-04 | 09:00-13:00 | 0 | Admin | no\n2026-03-05 | 09:30-17:30 | 30 | App | yes"),
       text("name", "Name on the timesheet", "Sok Dara", "Name", "Sok Dara"), num("daily_limit", "Regular hours per day", 8.0, 1, 24), num("weekly_limit", "Regular hours per week", 40.0, 1, 168), num("rate", "Hourly rate (optional)", 50.0, 0, 1000000), num("ot_mult", "Overtime pay multiplier", 1.5, 1, 5),
       text("currency", "Currency symbol", "$", "$", "$"), sel("format", "Result", "json", [("json", "Report on screen"), ("csv", "CSV file"), ("pdf", "PDF timesheet")])], None, "json|csv|pdf")
def timesheet_billable_hours_generator(p, files_in, limits):
    days = {}
    rows = []
    for i, ln in enumerate(lines_of(p["entries"], cap=500), 1):
        pr = _split(ln, 3, "date | start-end | break | project | billable")
        d_s, span, brk = pr[0], pr[1], pr[2]
        proj, bill = (pr[3] if len(pr) > 3 else ""), (pr[4] if len(pr) > 4 else "yes")
        d = _date(d_s, f"The date on line {i}")
        a, _, b = span.partition("-")
        s, e = _hm(a, f"Line {i} start"), _hm(b, f"Line {i} end")
        if e <= s:
            raise err("INVALID_TIME", f"Line {i}: the end time must be after the start time.")
        br = int(_num(brk or 0, f"The break on line {i}", 0, 1440))
        if br >= e - s:
            raise err("INVALID_TIME", f"Line {i}: the break is longer than the shift.")
        hrs = Decimal(e - s - br) / 60
        billable = bill.strip().lower() in ("yes", "y", "true", "1", "")
        days.setdefault(d, []).append((hrs, proj, billable))
        rows.append((d, a.strip() + "-" + b.strip(), br, proj, hrs, billable))
    if not rows:
        raise err("EMPTY_INPUT", "Please add at least one entry.")
    dl, wl = Decimal(str(p["daily_limit"])), Decimal(str(p["weekly_limit"]))
    per_day, weekly_reg = [], {}
    reg_total = ot_total = Decimal(0)
    bill_reg = bill_ot = Decimal(0)
    for d in sorted(days):
        tot = sum((h for h, _, _ in days[d]), Decimal(0))
        bil = sum((h for h, _, b in days[d] if b), Decimal(0))
        ot = max(tot - dl, Decimal(0))
        reg = tot - ot
        wk = d.isocalendar()[:2]
        room = max(wl - weekly_reg.get(wk, Decimal(0)), Decimal(0))
        if reg > room:
            ot += reg - room
            reg = room
        weekly_reg[wk] = weekly_reg.get(wk, Decimal(0)) + reg
        share = (bil / tot) if tot else Decimal(0)
        reg_total += reg
        ot_total += ot
        bill_reg += reg * share
        bill_ot += ot * share
        per_day.append({"date": str(d), "weekday": d.strftime("%a"), "hours": str(q2(tot)), "regular": str(q2(reg)), "overtime": str(q2(ot)), "billable hours": str(q2(bil))})
    rate = Decimal(str(p["rate"]))
    amount = bill_reg * rate + bill_ot * rate * Decimal(str(p["ot_mult"]))
    cur = p["currency"].strip()
    summary = {"totalHours": str(q2(reg_total + ot_total)), "regularHours": str(q2(reg_total)), "overtimeHours": str(q2(ot_total)), "billableHours": str(q2(bill_reg + bill_ot)), "billableAmount": f"{cur}{q2(amount):,}" if rate else "no rate given", "daysWorked": len(per_day)}
    if p["format"] == "csv":
        b = io.StringIO()
        w = _csv.writer(b)
        w.writerow(["date", "time", "break_min", "project", "hours", "billable"])
        for d, span, br, proj, h, bl in sorted(rows, key=lambda r: r[0]):
            w.writerow([d, span, br, proj, q2(h), "yes" if bl else "no"])
        w.writerow([])
        w.writerow(["total hours", summary["totalHours"], "overtime", summary["overtimeHours"], "billable", summary["billableHours"]])
        return binary(p, b.getvalue().encode(), "timesheet.csv", "text/csv", limits, summary)
    if p["format"] == "pdf":
        tr = [[str(d), span, proj or "-", f"{q2(h)}", "yes" if bl else "no"] for d, span, br, proj, h, bl in sorted(rows, key=lambda r: r[0])]
        pdf = build_pdf(title="Timesheet", from_block=p["name"], to_block="", meta=[("From", str(min(r[0] for r in rows))), ("To", str(max(r[0] for r in rows)))], columns=["Date", "Time", "Project", "Hours", "Billable"], rows=tr, col_widths=[0.18, 0.22, 0.32, 0.14, 0.14],
                        totals_rows=[("Regular hours", summary["regularHours"]), ("Overtime hours", summary["overtimeHours"]), ("Billable hours", summary["billableHours"])] + ([("Billable amount", summary["billableAmount"])] if rate else []), footer="Timesheet")
        return binary(p, pdf, "timesheet.pdf", "application/pdf", limits, summary)
    return rep(p, {"answer": f"{summary['totalHours']} hours, {summary['overtimeHours']} overtime", **summary, "byDay": per_day}, limits)


# ------------------------------------------------------------------ 2
def _wd(start: dt.date, n: int, weekends: bool) -> dt.date:
    d = start
    while not weekends and d.weekday() >= 5:
        d += dt.timedelta(days=1)
    k = 0
    while k < n:
        d += dt.timedelta(days=1)
        if weekends or d.weekday() < 5:
            k += 1
    return d


@tool(CAT, "project-milestone-deadline-planner", "plan", "Project Milestone & Deadline Planner", "ឧបករណ៍គ្រោងចំណុចសំខាន់ និងកាលកំណត់គម្រោង",
      "From tasks with durations and dependencies, find the critical path, each task's start and finish dates, slack and the project end date.",
      "ពីកិច្ចការដែលមានរយៈពេល និងភាពអាស្រ័យ រកផ្លូវសំខាន់ កាលបរិច្ឆេទចាប់ផ្តើម និងបញ្ចប់ ពេលទំនេរ និងកាលបរិច្ឆេទបញ្ចប់គម្រោង។",
      [text("start", "Project start (YYYY-MM-DD)", "2026-03-02", "2026-03-02", "2026-03-02"), area("tasks", "Tasks (id | name | working days | depends on ids, comma separated)", "A | Design | 3 |\nB | Build front end | 2 | A\nC | Build back end | 4 | A\nD | Launch | 1 | B, C"),
       boolean("weekends", "Count weekends as working days", False), text("deadline", "Deadline (optional, YYYY-MM-DD)", "", "2026-03-20", "2026-03-20")], None, "json")
def project_milestone_deadline_planner(p, files_in, limits):
    start = _date(p["start"], "The start date")
    tasks, order = {}, []
    for i, ln in enumerate(lines_of(p["tasks"], cap=500), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 3:
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') needs: id | name | working days | depends on.")
        tid = parts[0]
        if not tid or tid in tasks:
            raise err("DUPLICATE_ID", f"The task id '{tid[:20]}' on line {i} is empty or used twice.")
        dur = int(_num(parts[2], f"The duration on line {i}", 0, 3650))
        deps = [x.strip() for x in (parts[3] if len(parts) > 3 else "").split(",") if x.strip()]
        tasks[tid] = {"name": parts[1], "dur": dur, "deps": deps}
        order.append(tid)
    if not tasks:
        raise err("EMPTY_INPUT", "Please add at least one task.")
    for tid, t in tasks.items():
        for dep in t["deps"]:
            if dep not in tasks:
                raise err("UNKNOWN_DEPENDENCY", f"Task {tid} depends on '{dep[:20]}', which is not in the list.")
            if dep == tid:
                raise err("CYCLE", f"Task {tid} depends on itself.")
    state, topo = {}, []

    def visit(x, trail):
        if state.get(x) == 2:
            return
        if state.get(x) == 1:
            raise err("CYCLE", "The dependencies form a loop: " + " -> ".join(trail + [x]))
        state[x] = 1
        for d in tasks[x]["deps"]:
            visit(d, trail + [x])
        state[x] = 2
        topo.append(x)
    for x in order:
        visit(x, [])
    for x in topo:
        t = tasks[x]
        t["es"] = max((tasks[d]["ef"] for d in t["deps"]), default=0)
        t["ef"] = t["es"] + t["dur"]
    end = max(t["ef"] for t in tasks.values())
    succ = {x: [y for y in tasks if x in tasks[y]["deps"]] for x in tasks}
    for x in reversed(topo):
        t = tasks[x]
        t["lf"] = min((tasks[s]["ls"] for s in succ[x]), default=end)
        t["ls"] = t["lf"] - t["dur"]
        t["slack"] = t["ls"] - t["es"]
    crit = [x for x in order if tasks[x]["slack"] == 0]
    rows = []
    for x in sorted(order, key=lambda k: (tasks[k]["es"], order.index(k))):
        t = tasks[x]
        s_d = _wd(start, t["es"], p["weekends"]) if t["es"] else _wd(start, 0, p["weekends"])
        f_d = _wd(start, max(t["ef"] - 1, 0), p["weekends"]) if t["dur"] else s_d
        rows.append({"id": x, "task": t["name"], "days": t["dur"], "start": str(s_d), "finish": str(f_d), "slack days": t["slack"], "critical": "yes" if t["slack"] == 0 else "", "type": "milestone" if t["dur"] == 0 else "task"})
    finish = _wd(start, max(end - 1, 0), p["weekends"])
    d = {"answer": f"Project ends {finish} after {end} working days; critical path {' > '.join(crit)}", "projectStart": str(_wd(start, 0, p["weekends"])), "projectEnd": str(finish), "totalWorkingDays": end, "criticalPath": " > ".join(crit), "schedule": rows}
    if p["deadline"].strip():
        dl = _date(p["deadline"], "The deadline")
        d["deadlineCheck"] = f"On time: {(dl - finish).days} calendar days to spare" if finish <= dl else f"LATE by {(finish - dl).days} calendar days"
    return rep(p, d, limits)


# ------------------------------------------------------------------ 3
@tool(CAT, "sprint-velocity-capacity-planner", "plan", "Sprint Velocity & Capacity Planner", "ឧបករណ៍គ្រោងល្បឿន និងសមត្ថភាពស្ព្រីន",
      "Work out team capacity in hours and a realistic story-point commitment from members, time off, focus factor and past velocities.",
      "គណនាសមត្ថភាពក្រុមជាម៉ោង និងចំនួន story point ដែលអាចធ្វើបានពីសមាជិក ថ្ងៃឈប់ កត្តាផ្តោតអារម្មណ៍ និងល្បឿនកន្លងមក។",
      [area("members", "Team (name | days in sprint | days off | hours per day, optional)", "Dara | 10 | 0 | 6\nMaly | 10 | 2 | 6\nVuthy | 10 | 0 | 6"), num("focus", "Focus factor (share of time on sprint work)", 0.7, 0.1, 1.0), area("velocities", "Past velocities (points, comma or line separated)", "21, 18, 24, 20"),
       num("window", "Average the last N sprints", 3, 1, 20), num("hours_per_point", "Hours per point (optional, 0 = skip)", 0.0, 0, 1000)])
def sprint_velocity_capacity_planner(p, files_in, limits):
    rows, full_h, cap_h, full_d, avail_d = [], 0.0, 0.0, 0.0, 0.0
    for i, ln in enumerate(lines_of(p["members"], cap=100), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 3:
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') needs: name | days in sprint | days off.")
        days, off = _num(parts[1], f"Days on line {i}", 0, 60), _num(parts[2], f"Days off on line {i}", 0, 60)
        if off > days:
            raise err("INVALID_LINE", f"Line {i}: days off cannot be more than the sprint days.")
        hpd = _num(parts[3], f"Hours per day on line {i}", 0.5, 24) if len(parts) > 3 and parts[3] else 6.0
        cap = (days - off) * hpd * p["focus"]
        full_h += days * hpd * p["focus"]
        cap_h += cap
        full_d += days
        avail_d += days - off
        rows.append({"member": parts[0], "available days": f"{days - off:g}", "focus hours": f"{cap:.1f}"})
    if not rows:
        raise err("EMPTY_INPUT", "Please add at least one team member.")
    vel = [_num(x, "A velocity", 0, 10000) for x in p["velocities"].replace("\n", ",").replace(";", ",").split(",") if x.strip()]
    ratio = avail_d / full_d if full_d else 0
    d = {"teamFocusHours": round(cap_h, 1), "fullAttendanceHours": round(full_h, 1), "availability": f"{ratio * 100:.1f}%", "members": rows}
    if p["hours_per_point"]:
        d["pointsFromHours"] = math.floor(cap_h / p["hours_per_point"])
    if vel:
        last = vel[-p["window"]:]
        avg = sum(last) / len(last)
        sd = pstdev(last) if len(last) > 1 else 0.0
        commit = avg * ratio
        d.update({"sprintsUsed": len(last), "averageVelocity": round(avg, 2), "velocityStdDev": round(sd, 2), "suggestedCommitment": math.floor(commit), "likelyRange": f"{max(0, math.floor(commit - sd * ratio))} to {math.ceil(commit + sd * ratio)}"})
        d["answer"] = f"Commit to about {math.floor(commit)} points ({ratio * 100:.0f}% availability)"
    else:
        d["answer"] = f"Capacity {cap_h:.1f} focus hours"
    return rep(p, {"answer": d.pop("answer"), **d}, limits)


# ------------------------------------------------------------------ 4
@tool(CAT, "raci-responsibility-matrix-builder", "docs", "RACI Responsibility Matrix Builder", "ឧបករណ៍បង្កើតតារាង RACI ទទួលខុសត្រូវ",
      "Check a tasks-by-roles RACI chart (one Accountable, at least one Responsible) and get it as a Markdown, HTML or CSV table.",
      "ពិនិត្យតារាង RACI កិច្ចការតាមតួនាទី (មាន Accountable មួយ និង Responsible យ៉ាងតិចមួយ) ហើយទទួលបានជាតារាង Markdown HTML ឬ CSV។",
      [area("matrix", "Matrix (CSV: task, then one column per person or role; cells R, A, C, I)", "task,PM,Dev,QA,Client\nWrite spec,A,R,C,I\nBuild feature,A,R,I,\nTest release,I,C,R,\nSign off,R,,C,A"), sel("format", "Result", "json", [("json", "Report with table"), ("md", "Markdown file"), ("html", "HTML file"), ("csv", "CSV file")])], None, "json|md|html|csv")
def raci_responsibility_matrix_builder(p, files_in, limits):
    heads, rows = parse_table(p["matrix"], header=True, min_cols=2, label="matrix")
    roles = [h.strip() for h in heads[1:]]
    issues, table = [], []
    counts = {"R": 0, "A": 0, "C": 0, "I": 0}
    roleload = {r: 0 for r in roles}
    for n, r in enumerate(rows, 2):
        cells = [str(c).strip().upper().replace(" ", "") for c in r[1:len(roles) + 1]] + [""] * (len(roles) - len(r[1:]))
        for rl_, c in zip(roles, cells):
            for ch in c.replace("/", ""):
                if ch not in "RACI":
                    issues.append(f"Row {n} ({str(r[0])[:30]}): '{c}' under {rl_} has a letter that is not R, A, C or I.")
                    break
            for ch in set(c.replace("/", "")) & set("RACI"):
                counts[ch] += 1
                if ch in "RA":
                    roleload[rl_] += 1
        a = sum(1 for c in cells if "A" in c)
        rr = sum(1 for c in cells if "R" in c)
        if a == 0:
            issues.append(f"'{str(r[0])[:30]}' has no Accountable (A).")
        if a > 1:
            issues.append(f"'{str(r[0])[:30]}' has {a} Accountable roles; there must be exactly one.")
        if rr == 0:
            issues.append(f"'{str(r[0])[:30]}' has no Responsible (R).")
        table.append([str(r[0]).strip()] + cells)
    if not table:
        raise err("EMPTY_INPUT", "The matrix has no task rows.")
    for rl_, n_ in roleload.items():
        if n_ == 0:
            issues.append(f"{rl_} has no R or A on any task (check whether this role is needed).")
    head = ["Task"] + roles
    md = "| " + " | ".join(head) + " |\n|" + "---|" * len(head) + "\n" + "\n".join("| " + " | ".join(c.replace("|", "/") for c in r) + " |" for r in table) + "\n"
    htm = "<table>\n<thead><tr>" + "".join(f"<th>{_html.escape(h)}</th>" for h in head) + "</tr></thead>\n<tbody>\n" + "\n".join("<tr>" + "".join(f"<td>{_html.escape(c)}</td>" for c in r) + "</tr>" for r in table) + "\n</tbody>\n</table>\n"
    b = io.StringIO()
    w = _csv.writer(b)
    w.writerow(head)
    w.writerows(table)
    meta = {"tasks": len(table), "roles": len(roles), "problems": len(issues), "valid": not issues}
    if p["format"] == "md":
        return binary(p, md.encode(), "raci-matrix.md", "text/markdown", limits, meta)
    if p["format"] == "html":
        return binary(p, htm.encode(), "raci-matrix.html", "text/html", limits, meta)
    if p["format"] == "csv":
        return binary(p, b.getvalue().encode(), "raci-matrix.csv", "text/csv", limits, meta)
    d = {"answer": "The matrix is valid" if not issues else f"{len(issues)} problem(s) found", "valid": "yes" if not issues else "no", "tasks": len(table), "roles": len(roles), "responsible": counts["R"], "accountable": counts["A"], "consulted": counts["C"], "informed": counts["I"]}
    if issues:
        d["problemList"] = [{"problem": x} for x in issues[:100]]
    d["markdownTable"] = md.rstrip()
    return rep(p, d, limits)


# ------------------------------------------------------------------ 5
@tool(CAT, "pert-three-point-estimator", "plan", "PERT Three-Point Estimator", "ឧបករណ៍ប៉ាន់ស្មាន PERT បីចំណុច",
      "From optimistic, most likely and pessimistic estimates, get the expected duration, standard deviation and a 95% range for each task and the whole project.",
      "ពីការប៉ាន់ស្មានសុទិដ្ឋិនិយម ទំនងបំផុត និងទុទិដ្ឋិនិយម ទទួលបានរយៈពេលរំពឹងទុក គម្លាតស្តង់ដារ និងជួរ ៩៥% សម្រាប់កិច្ចការនីមួយៗ និងគម្រោងទាំងមូល។",
      [area("tasks", "Tasks (name | optimistic | most likely | pessimistic)", "Design | 2 | 4 | 12\nBuild | 5 | 8 | 17\nTest | 2 | 3 | 8"), text("unit", "Unit", "days", "days", "days"), num("deadline", "Deadline in the same unit (optional, 0 = none)", 0.0, 0, 1000000)])
def pert_three_point_estimator(p, files_in, limits):
    rows, tot_e, tot_v = [], 0.0, 0.0
    for i, ln in enumerate(lines_of(p["tasks"], cap=300), 1):
        n, o, m, pe = _split(ln, 4, "name | optimistic | most likely | pessimistic")[:4]
        o, m, pe = _num(o, f"Optimistic on line {i}", 0, 1e9), _num(m, f"Most likely on line {i}", 0, 1e9), _num(pe, f"Pessimistic on line {i}", 0, 1e9)
        if not o <= m <= pe:
            raise err("INVALID_ESTIMATE", f"Line {i} ('{n[:30]}'): the estimates must go optimistic <= most likely <= pessimistic.")
        e, sd = (o + 4 * m + pe) / 6, (pe - o) / 6
        tot_e += e
        tot_v += sd * sd
        rows.append({"task": n, "optimistic": f"{o:g}", "most likely": f"{m:g}", "pessimistic": f"{pe:g}", "expected": f"{e:.2f}", "std dev": f"{sd:.2f}", "95% range": f"{max(e - 1.96 * sd, o):.2f} to {min(e + 1.96 * sd, pe):.2f}"})
    if not rows:
        raise err("EMPTY_INPUT", "Please add at least one task.")
    sd = math.sqrt(tot_v)
    u = p["unit"].strip() or "units"
    d = {"answer": f"Expected {tot_e:.2f} {u}, 95% between {max(tot_e - 1.96 * sd, 0):.2f} and {tot_e + 1.96 * sd:.2f}", "expectedTotal": f"{tot_e:.2f} {u}", "totalStdDev": f"{sd:.2f}", "range68": f"{max(tot_e - sd, 0):.2f} to {tot_e + sd:.2f}", "range95": f"{max(tot_e - 1.96 * sd, 0):.2f} to {tot_e + 1.96 * sd:.2f}", "tasks": rows}
    if p["deadline"] and sd > 0:
        d["chanceToMeetDeadline"] = f"{NormalDist(tot_e, sd).cdf(p['deadline']) * 100:.1f}%"
    elif p["deadline"]:
        d["chanceToMeetDeadline"] = "100%" if tot_e <= p["deadline"] else "0%"
    return rep(p, d, limits)


# ------------------------------------------------------------------ 6
@tool(CAT, "meeting-agenda-minutes-formatter", "docs", "Meeting Agenda & Minutes Formatter", "ឧបករណ៍រៀបចំរបៀបវារៈ និងកំណត់ហេតុប្រជុំ",
      "Turn agenda items, notes, decisions and action items into clean meeting minutes as Markdown or a PDF.",
      "បំលែងរបៀបវារៈ កំណត់ចំណាំ ការសម្រេចចិត្ត និងសកម្មភាពទៅជាកំណត់ហេតុប្រជុំស្អាតជា Markdown ឬ PDF។",
      [text("title", "Meeting title", "Weekly project sync", "Title", "Weekly project sync"), text("date", "Date (YYYY-MM-DD)", "2026-03-06", "2026-03-06", "2026-03-06"), text("time", "Time or place (optional)", "10:00, Room 2", "", "10:00, Room 2"), area("attendees", "Attendees (one per line or comma separated)", "Dara\nMaly\nVuthy"),
       area("agenda", "Agenda items (one per line)", "Status update\nBudget review\nNext steps"), area("notes", "Discussion notes", "Budget is on track. Design review moved to Friday.", required=False), area("decisions", "Decisions (one per line)", "Launch date stays 2026-04-01", required=False),
       area("actions", "Action items (owner | task | due date)", "Dara | Send revised plan | 2026-03-09\nMaly | Book the review room | 2026-03-08", required=False), sel("format", "Result", "md", [("md", "Markdown"), ("pdf", "PDF")])], None, "md|pdf")
def meeting_agenda_minutes_formatter(p, files_in, limits):
    d = _date(p["date"], "The date")
    att = [a.strip() for a in p["attendees"].replace(",", "\n").split("\n") if a.strip()]
    agenda, decisions = lines_of(p["agenda"], cap=100), lines_of(p["decisions"], cap=100)
    acts = []
    for i, ln in enumerate(lines_of(p["actions"], cap=100), 1):
        o, t, *rest = [x.strip() for x in ln.split("|")]
        due = rest[0] if rest else ""
        if due:
            _date(due, f"The due date on action {i}")
        acts.append((o, t, due))
    meta = {"attendees": len(att), "agendaItems": len(agenda), "decisions": len(decisions), "actionItems": len(acts)}
    if p["format"] == "pdf":
        pdf = build_pdf(title="Meeting minutes", from_block=p["title"], to_block="", meta=[("Date", str(d)), ("When / where", p["time"])], columns=["Owner", "Action", "Due"] if acts else None, rows=[[o, t, due or "-"] for o, t, due in acts] if acts else None, col_widths=[0.2, 0.62, 0.18],
                        sections=[("Attendees", ", ".join(att)), ("Agenda", "\n".join(f"{i}. {a}" for i, a in enumerate(agenda, 1))), ("Discussion", p["notes"]), ("Decisions", "\n".join("- " + x for x in decisions))], footer=p["title"][:80], accent="#374151")
        return binary(p, pdf, "meeting-minutes.pdf", "application/pdf", limits, meta)
    out = [f"# {p['title']}", "", f"**Date:** {d}" + (f"  \n**When / where:** {p['time']}" if p["time"].strip() else ""), ""]
    if att:
        out += ["## Attendees", ""] + [f"- {a}" for a in att] + [""]
    if agenda:
        out += ["## Agenda", ""] + [f"{i}. {a}" for i, a in enumerate(agenda, 1)] + [""]
    if p["notes"].strip():
        out += ["## Discussion", "", p["notes"].strip(), ""]
    if decisions:
        out += ["## Decisions", ""] + [f"- {x}" for x in decisions] + [""]
    if acts:
        out += ["## Action items", "", "| Owner | Action | Due |", "|---|---|---|"] + [f"| {o} | {t.replace('|', '/')} | {due or '-'} |" for o, t, due in acts] + [""]
    return binary(p, "\n".join(out).encode(), "meeting-minutes.md", "text/markdown", limits, meta)


# ------------------------------------------------------------------ 7
@tool(CAT, "eisenhower-task-prioritizer", "plan", "Eisenhower Task Prioritizer", "ឧបករណ៍តម្រៀបអាទិភាពកិច្ចការ Eisenhower",
      "Score tasks for urgency and importance and sort them into the four Eisenhower quadrants: do first, schedule, delegate and drop.",
      "ដាក់ពិន្ទុកិច្ចការតាមភាពបន្ទាន់ និងសារៈសំខាន់ ហើយតម្រៀបទៅក្នុងបួនប្រភេទ Eisenhower៖ ធ្វើមុន កំណត់ពេល ប្រគល់ និងបោះបង់។",
      [area("tasks", "Tasks (name | urgency 1-10 | importance 1-10)", "Fix payment bug | 9 | 9\nPlan next quarter | 3 | 9\nReply to routine emails | 7 | 3\nBrowse social media | 4 | 1\nPrepare client demo | 8 | 8"), num("threshold", "A score at or above this counts as high", 5, 1, 10)])
def eisenhower_task_prioritizer(p, files_in, limits):
    t = p["threshold"]
    quad = {"1 Do first": [], "2 Schedule": [], "3 Delegate": [], "4 Eliminate": []}
    for i, ln in enumerate(lines_of(p["tasks"], cap=300), 1):
        n, u, im = _split(ln, 3, "name | urgency | importance")[:3]
        u, im = _num(u, f"Urgency on line {i}", 1, 10), _num(im, f"Importance on line {i}", 1, 10)
        k = "1 Do first" if u >= t and im >= t else "2 Schedule" if im >= t else "3 Delegate" if u >= t else "4 Eliminate"
        quad[k].append((n, u, im))
    total = sum(len(v) for v in quad.values())
    if not total:
        raise err("EMPTY_INPUT", "Please add at least one task.")
    advice = {"1 Do first": "Do these now.", "2 Schedule": "Block time in your calendar.", "3 Delegate": "Hand off or batch these.", "4 Eliminate": "Drop or postpone these."}
    d = {"answer": f"{len(quad['1 Do first'])} to do first, {len(quad['2 Schedule'])} to schedule, {len(quad['3 Delegate'])} to delegate, {len(quad['4 Eliminate'])} to drop", "tasks": total}
    order = []
    for k, v in quad.items():
        v.sort(key=lambda x: (-(x[2] * 2 + x[1]), x[0]))
        d[k[2:].lower().replace(" ", "") + "Count"] = len(v)
        for rank, (n, u, im) in enumerate(v, 1):
            order.append({"quadrant": k[2:], "rank": rank, "task": n, "urgency": f"{u:g}", "importance": f"{im:g}", "advice": advice[k]})
    d["plan"] = order
    return rep(p, d, limits)


# ------------------------------------------------------------------ 8 / 9 / 11 printables
def _canvas(paper, landscape=False):
    pg = _paper(paper)
    size = (pg[1], pg[0]) if landscape else pg
    buf = io.BytesIO()
    return buf, rl.Canvas(buf, pagesize=size), size


@tool(CAT, "habit-tracker-printable-pdf", "print", "Habit Tracker Printable PDF", "ឧបករណ៍បង្កើតតារាងតាមដានទម្លាប់ PDF",
      "Make a printable habit tracker grid for a month or a week with your own habits and tick boxes.",
      "បង្កើតតារាងតាមដានទម្លាប់ដែលអាចបោះពុម្ពបានសម្រាប់មួយខែ ឬមួយសប្តាហ៍ ជាមួយទម្លាប់របស់អ្នក និងប្រអប់ធីក។",
      [area("habits", "Habits (one per line)", "Drink 2 litres of water\nExercise 30 minutes\nRead 20 pages\nMeditate\nNo sugar"), sel("span", "Period", "month", [("month", "A whole month"), ("week", "One week")]), text("month", "Month (YYYY-MM) or week start (YYYY-MM-DD)", "2026-02", "2026-02", "2026-02"),
       text("title", "Title", "Habit tracker", "Habit tracker", "Habit tracker"), text("accent", "Accent colour", "#2563EB", "#2563EB", "#2563EB"), num("extra_rows", "Empty extra rows", 2, 0, 10), PAPER_OPT], None, "pdf")
def habit_tracker_printable_pdf(p, files_in, limits):
    habits = lines_of(p["habits"], cap=40)
    if not habits:
        raise err("EMPTY_INPUT", "Please add at least one habit.")
    s = p["month"].strip()
    try:
        if p["span"] == "month":
            y, m = int(s[:4]), int(s[5:7])
            ndays = calendar.monthrange(y, m)[1]
            first = dt.date(y, m, 1)
            label = first.strftime("%B %Y")
        else:
            first = dt.date.fromisoformat(s if len(s) == 10 else s + "-01")
            ndays = 7
            label = f"Week of {first}"
    except (ValueError, IndexError):
        raise err("INVALID_DATE", "Enter a month like 2026-02 or a week start like 2026-02-02.") from None
    buf, c, (W, H) = _canvas(p["paper"], True)
    m = 12 * MM
    acc = hex_color(p["accent"])
    c.setFillColor(acc)
    c.setFont(_BOLD, 18)
    c.drawString(m, H - m - 6, p["title"][:60])
    c.setFont(_FONT, 11)
    c.setFillColorRGB(0.3, 0.3, 0.3)
    c.drawString(m, H - m - 22, label)
    nrows = len(habits) + p["extra_rows"]
    namew = 58 * MM
    top = H - m - 34
    cw = (W - 2 * m - namew) / ndays
    rh = min(11 * MM, (top - m - 8 * MM) / (nrows + 1))
    c.setFont(_BOLD, 7)
    for d_ in range(ndays):
        dd = first + dt.timedelta(days=d_)
        c.setFillColor(acc)
        c.rect(m + namew + d_ * cw, top - rh, cw, rh, stroke=0, fill=1)
        c.setFillColorRGB(1, 1, 1)
        c.drawCentredString(m + namew + (d_ + 0.5) * cw, top - rh / 2 + 1, str(dd.day) if p["span"] == "month" else f"{dd.strftime('%a')} {dd.day}")
    c.setFillColor(acc)
    c.rect(m, top - rh, namew, rh, stroke=0, fill=1)
    c.setFillColorRGB(1, 1, 1)
    c.setFont(_BOLD, 9)
    c.drawString(m + 3, top - rh / 2 - 3, "Habit")
    c.setStrokeColorRGB(0.6, 0.6, 0.6)
    c.setLineWidth(0.4)
    for r in range(nrows):
        y = top - (r + 2) * rh
        c.setFillColorRGB(0.1, 0.1, 0.1)
        c.setFont(_FONT, 9)
        if r < len(habits):
            c.drawString(m + 3, y + rh / 2 - 3, habits[r][:38])
        c.rect(m, y, namew, rh)
        for d_ in range(ndays):
            c.rect(m + namew + d_ * cw, y, cw, rh)
    c.save()
    return binary(p, buf.getvalue(), "habit-tracker.pdf", "application/pdf", limits, {"habits": len(habits), "days": ndays, "period": label})


@tool(CAT, "daily-weekly-planner-pdf", "print", "Daily & Weekly Planner PDF", "ឧបករណ៍បង្កើតកាលវិភាគប្រចាំថ្ងៃ និងសប្តាហ៍ PDF",
      "Make a printable daily or weekly planner with time blocks, your top three goals and a notes area.",
      "បង្កើតកាលវិភាគប្រចាំថ្ងៃ ឬសប្តាហ៍ដែលអាចបោះពុម្ពបាន ជាមួយប្លុកម៉ោង គោលដៅសំខាន់បីរបស់អ្នក និងកន្លែងកំណត់ចំណាំ។",
      [sel("kind", "Planner", "daily", [("daily", "Daily"), ("weekly", "Weekly (Monday to Sunday)")]), text("date", "Date or week start (YYYY-MM-DD)", "2026-03-02", "2026-03-02", "2026-03-02"), num("start_hour", "First hour", 7, 0, 23), num("end_hour", "Last hour", 21, 1, 24), sel("step", "Block length", "60", [("30", "30 minutes"), ("60", "1 hour")]),
       area("goals", "Top 3 goals (one per line, optional)", "Finish proposal\nWorkout\nCall the bank", required=False), text("title", "Title", "Planner", "Planner", "Planner"), text("accent", "Accent colour", "#2563EB", "#2563EB", "#2563EB"), PAPER_OPT], None, "pdf")
def daily_weekly_planner_pdf(p, files_in, limits):
    d0 = _date(p["date"], "The date")
    if p["end_hour"] <= p["start_hour"]:
        raise err("INVALID_HOURS", "The last hour must be after the first hour.")
    weekly = p["kind"] == "weekly"
    buf, c, (W, H) = _canvas(p["paper"], weekly)
    m = 12 * MM
    acc = hex_color(p["accent"])
    goals = lines_of(p["goals"], cap=3)
    c.setFillColor(acc)
    c.setFont(_BOLD, 18)
    c.drawString(m, H - m - 6, p["title"][:50])
    c.setFont(_FONT, 11)
    c.setFillColorRGB(0.3, 0.3, 0.3)
    c.drawString(m, H - m - 22, (f"Week of {d0}" if weekly else d0.strftime("%A, %d %B %Y")))
    y = H - m - 34
    if goals or not weekly:
        c.setFillColor(acc)
        c.setFont(_BOLD, 10)
        c.drawString(m, y, "TOP 3 GOALS")
        c.setFillColorRGB(0.1, 0.1, 0.1)
        c.setFont(_FONT, 10)
        for i in range(3):
            yy = y - 14 - i * 14
            c.rect(m, yy - 2, 8, 8)
            c.setStrokeColorRGB(0.7, 0.7, 0.7)
            c.line(m + 14, yy - 2, (W - m) if weekly else (W - m), yy - 2)
            c.setStrokeColorRGB(0, 0, 0)
            if i < len(goals):
                c.drawString(m + 16, yy, goals[i][:90])
        y -= 62
    step = int(p["step"])
    slots = [(p["start_hour"] * 60 + k * step) for k in range(((p["end_hour"] - p["start_hour"]) * 60) // step)]
    notes_h = 0 if weekly else 34 * MM
    area_h = y - m - notes_h
    rh = area_h / (len(slots) + (1 if weekly else 0))
    timew = 16 * MM
    cols = 7 if weekly else 1
    cw = (W - 2 * m - timew) / cols
    c.setStrokeColorRGB(0.65, 0.65, 0.65)
    c.setLineWidth(0.4)
    if weekly:
        for k in range(7):
            dd = d0 + dt.timedelta(days=k)
            c.setFillColor(acc)
            c.rect(m + timew + k * cw, y - rh, cw, rh, stroke=0, fill=1)
            c.setFillColorRGB(1, 1, 1)
            c.setFont(_BOLD, 8)
            c.drawCentredString(m + timew + (k + 0.5) * cw, y - rh / 2 - 3, f"{dd.strftime('%a')} {dd.day}")
        y -= rh
    for i, mins in enumerate(slots):
        yy = y - (i + 1) * rh
        c.setFillColorRGB(0.2, 0.2, 0.2)
        c.setFont(_FONT, 8)
        c.drawString(m, yy + rh / 2 - 3, f"{mins // 60:02d}:{mins % 60:02d}")
        for k in range(cols):
            c.rect(m + timew + k * cw, yy, cw, rh)
    if not weekly:
        c.setFillColor(acc)
        c.setFont(_BOLD, 10)
        c.drawString(m, m + notes_h - 12, "NOTES")
        for k in range(1, 5):
            c.line(m, m + notes_h - 12 - k * 6 * MM, W - m, m + notes_h - 12 - k * 6 * MM)
    c.save()
    return binary(p, buf.getvalue(), f"{p['kind']}-planner.pdf", "application/pdf", limits, {"blocks": len(slots), "kind": p["kind"]})


# ------------------------------------------------------------------ 10
@tool(CAT, "okr-goal-progress-calculator", "plan", "OKR Goal Progress Calculator", "ឧបករណ៍គណនាវឌ្ឍនភាពគោលដៅ OKR",
      "Score objectives and weighted key results from start, current and target values and get overall progress with an on-track, at-risk or off-track status.",
      "ដាក់ពិន្ទុគោលដៅ និងលទ្ធផលគន្លឹះដែលមានទម្ងន់ ពីតម្លៃចាប់ផ្តើម បច្ចុប្បន្ន និងគោលដៅ ហើយទទួលបានវឌ្ឍនភាពសរុប និងស្ថានភាព។",
      [area("rows", "Key results (CSV: objective, key_result, start, current, target, weight)", "objective,key_result,start,current,target,weight\nGrow revenue,Monthly sales,0,50,100,1\nGrow revenue,Cut refund rate (%),10,5,0,1\nImprove quality,Bugs fixed,0,12,10,2"), num("good", "On track at or above (%)", 70.0, 1, 100), num("risk", "At risk at or above (%)", 40.0, 0, 99), boolean("cap", "Cap each key result at 100%", True)])
def okr_goal_progress_calculator(p, files_in, limits):
    if p["risk"] >= p["good"]:
        raise err("INVALID_THRESHOLDS", "The at-risk percentage must be lower than the on-track percentage.")
    heads, rows = parse_table(p["rows"], header=True, min_cols=5, label="key results")
    oi, ki, si, ci, ti = _col(heads, "objective", "goal"), _col(heads, "key_result", "kr", "key"), _col(heads, "start", "baseline"), _col(heads, "current", "now", "actual"), _col(heads, "target", "goal_value", "end")
    wi = _col(heads, "weight", "w", required=False)
    objs, order = {}, []

    def status(x):
        return "on track" if x >= p["good"] else "at risk" if x >= p["risk"] else "off track"
    krs = []
    for n, r in enumerate(rows, 2):
        s_, c_, t_ = _num(r[si], f"Start on row {n}"), _num(r[ci], f"Current on row {n}"), _num(r[ti], f"Target on row {n}")
        w = _num(r[wi], f"Weight on row {n}", 0.01, 1000) if wi is not None and str(r[wi]).strip() else 1.0
        if s_ == t_:
            raise err("INVALID_TARGET", f"Row {n}: the start and the target are the same, so progress cannot be measured.")
        pr = (c_ - s_) / (t_ - s_) * 100
        pr = max(0.0, min(pr, 100.0)) if p["cap"] else max(pr, 0.0)
        o = str(r[oi]).strip()
        if o not in objs:
            objs[o] = []
            order.append(o)
        objs[o].append((pr, w))
        krs.append({"objective": o, "key result": str(r[ki]).strip(), "progress %": f"{pr:.1f}", "weight": f"{w:g}", "status": status(pr)})
    summ, tw, ts = [], 0.0, 0.0
    for o in order:
        w = sum(x[1] for x in objs[o])
        pr = sum(x[0] * x[1] for x in objs[o]) / w
        summ.append({"objective": o, "progress %": f"{pr:.1f}", "key results": len(objs[o]), "status": status(pr)})
        tw += 1
        ts += pr
    overall = ts / tw
    return rep(p, {"answer": f"Overall {overall:.1f}% ({status(overall)})", "overallProgress": f"{overall:.1f}%", "overallStatus": status(overall), "objectives": summ, "keyResults": krs}, limits)


# ------------------------------------------------------------------ 11
@tool(CAT, "checklist-markdown-to-printable-pdf", "print", "Checklist to Printable PDF", "ឧបករណ៍បំលែងបញ្ជីត្រួតពិនិត្យទៅជា PDF បោះពុម្ព",
      "Turn a nested Markdown-style checklist into a clean printable PDF with tick boxes, sections and indentation.",
      "បំលែងបញ្ជីត្រួតពិនិត្យបែប Markdown ដែលមានកម្រិតទៅជា PDF ស្អាតសម្រាប់បោះពុម្ពជាមួយប្រអប់ធីក ផ្នែក និងការចូលបន្ទាត់។",
      [text("title", "Title", "Launch checklist", "Title", "Launch checklist"), area("items", "Checklist (use - [ ] for items, # for headings, indent by 2 spaces)", "# Before launch\n- [ ] Final testing\n  - [ ] Payment flow\n  - [ ] Mobile layout\n- [x] Backup the database\n# After launch\n- [ ] Announce on social media\n- [ ] Monitor errors"),
       boolean("show_done", "Show items marked [x] as ticked", True), num("font", "Text size (pt)", 11, 8, 18), text("accent", "Accent colour", "#2563EB", "#2563EB", "#2563EB"), PAPER_OPT], None, "pdf")
def checklist_markdown_to_printable_pdf(p, files_in, limits):
    items = []
    for ln in p["items"].replace("\r", "").split("\n")[:1000]:
        if not ln.strip():
            continue
        t = ln.expandtabs(2)
        ind = (len(t) - len(t.lstrip(" "))) // 2
        s = t.strip()
        if s.startswith("#"):
            items.append(("h", 0, s.lstrip("# ").strip(), False))
            continue
        done = False
        for pre in ("- [x]", "- [X]", "* [x]", "* [X]"):
            if s.startswith(pre):
                done, s = True, s[len(pre):]
                break
        else:
            for pre in ("- [ ]", "* [ ]", "- ", "* ", "[ ]"):
                if s.startswith(pre):
                    s = s[len(pre):]
                    break
        items.append(("i", min(ind, 6), s.strip(), done))
    if not [x for x in items if x[0] == "i"]:
        raise err("EMPTY_INPUT", "Please add at least one checklist item.")
    buf, c, (W, H) = _canvas(p["paper"])
    m = 18 * MM
    acc = hex_color(p["accent"])
    size = p["font"]
    y = H - m - 8
    c.setFillColor(acc)
    c.setFont(_BOLD, 20)
    c.drawString(m, y, p["title"][:60])
    c.setStrokeColor(acc)
    c.setLineWidth(1.5)
    c.line(m, y - 8, W - m, y - 8)
    y -= 30
    from reportlab.lib.utils import simpleSplit
    boxes = 0
    for kind, ind, txt, done in items:
        font = _BOLD if kind == "h" else _FONT
        fs = size + 3 if kind == "h" else size
        x0 = m + ind * 8 * MM
        avail = W - m - (x0 + (0 if kind == "h" else size + 8))
        wrapped = simpleSplit(txt, font, fs, avail) or [""]
        need = len(wrapped) * fs * 1.35 + (8 if kind == "h" else 3)
        if y - need < m:
            c.showPage()
            y = H - m
        if kind == "h":
            y -= 6
            c.setFillColor(acc)
        else:
            c.setFillColorRGB(0.1, 0.1, 0.1)
        c.setFont(font, fs)
        for k, w in enumerate(wrapped):
            c.drawString(x0 + (0 if kind == "h" else size + 8), y - k * fs * 1.35, w)
        if kind == "i":
            bs = size * 0.85
            c.setStrokeColorRGB(0.2, 0.2, 0.2)
            c.setLineWidth(0.8)
            c.rect(x0, y - 1, bs, bs)
            boxes += 1
            if done and p["show_done"]:
                c.setStrokeColor(acc)
                c.setLineWidth(1.6)
                c.line(x0 + 1.5, y + bs / 2 - 1, x0 + bs * 0.4, y + 0.5)
                c.line(x0 + bs * 0.4, y + 0.5, x0 + bs - 1, y + bs - 2)
        y -= need
    c.save()
    return binary(p, buf.getvalue(), "checklist.pdf", "application/pdf", limits, {"items": boxes, "headings": sum(1 for x in items if x[0] == "h"), "ticked": sum(1 for x in items if x[0] == "i" and x[3])})


# ------------------------------------------------------------------ 12
@tool(CAT, "team-standup-report-formatter", "docs", "Team Standup Report Formatter", "ឧបករណ៍រៀបចំរបាយការណ៍ប្រជុំប្រចាំថ្ងៃរបស់ក្រុម",
      "Turn each person's yesterday, today and blockers into a tidy digest for Slack, Markdown or plain text.",
      "បំលែងអ្វីដែលបានធ្វើម្សិលមិញ ថ្ងៃនេះ និងឧបសគ្គរបស់មនុស្សម្នាក់ៗទៅជាសេចក្តីសង្ខេបស្អាតសម្រាប់ Slack Markdown ឬអក្សរធម្មតា។",
      [text("team", "Team name", "Platform team", "Team", "Platform team"), text("date", "Date (YYYY-MM-DD)", "2026-03-06", "2026-03-06", "2026-03-06"), area("members", "Members (name | yesterday | today | blockers) separate items with ;", "Dara | Fixed login bug; Reviewed PR 12 | Start payment API | None\nMaly | Wrote test plan | Run QA on release; Update docs | Waiting for staging access\nVuthy | Deployed v1.2 | Monitor errors | none"),
       sel("style", "Format", "slack", [("slack", "Slack"), ("markdown", "Markdown"), ("plain", "Plain text")]), boolean("blockers_first", "Show blockers at the top", True)])
def team_standup_report_formatter(p, files_in, limits):
    d = _date(p["date"], "The date")
    mem = []
    for i, ln in enumerate(lines_of(p["members"], cap=100), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 3:
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') needs: name | yesterday | today | blockers.")
        items = lambda s: [x.strip() for x in s.split(";") if x.strip()]
        bl = [b for b in items(parts[3] if len(parts) > 3 else "") if b.lower() not in ("none", "no", "n/a", "-", "nothing")]
        mem.append((parts[0], items(parts[1]), items(parts[2]), bl))
    if not mem:
        raise err("EMPTY_INPUT", "Please add at least one team member.")
    b = {"slack": ("*", "*", "•"), "markdown": ("**", "**", "-"), "plain": ("", "", "-")}[p["style"]]
    h = (lambda s: f"{b[0]}{s}{b[1]}")
    out = [h(f"{p['team']} standup - {d.strftime('%a %d %b %Y')}"), ""]
    blk = [(n, x) for n, _, _, bl in mem for x in bl]
    if p["blockers_first"] and blk:
        out += [h("Blockers"), *[f"{b[2]} {n}: {x}" for n, x in blk], ""]
    for n, y, t, bl in mem:
        out += [h(n)]
        if y:
            out += ["Yesterday:"] + [f"  {b[2]} {x}" for x in y]
        if t:
            out += ["Today:"] + [f"  {b[2]} {x}" for x in t]
        if bl and not p["blockers_first"]:
            out += ["Blockers:"] + [f"  {b[2]} {x}" for x in bl]
        out.append("")
    return rep(p, {"answer": f"{len(mem)} members, {len(blk)} blocker(s)", "members": len(mem), "blockers": len(blk), "digest": "\n".join(out).rstrip()}, limits)


# ------------------------------------------------------------------ 13
_RATING = [(1, 4, "Low", "#4ADE80"), (5, 9, "Medium", "#FACC15"), (10, 16, "High", "#FB923C"), (17, 25, "Critical", "#EF4444")]


def _rating(score: int):
    return next(r for r in _RATING if r[0] <= score <= r[1])


@tool(CAT, "risk-matrix-score-calculator", "plan", "Risk Matrix & Score Calculator", "ឧបករណ៍គណនាម៉ាទ្រីស និងពិន្ទុហានិភ័យ",
      "Score risks as likelihood times impact, sort a risk register and draw the 5 by 5 risk matrix as an SVG or PNG.",
      "ដាក់ពិន្ទុហានិភ័យជាភាពទំនងគុណផលប៉ះពាល់ តម្រៀបបញ្ជីហានិភ័យ និងគូរម៉ាទ្រីសហានិភ័យ 5 គុណ 5 ជា SVG ឬ PNG។",
      [area("risks", "Risks (name | likelihood 1-5 | impact 1-5 | owner, optional)", "Key developer leaves | 3 | 4 | PM\nServer outage | 2 | 5 | Ops\nScope creep | 4 | 3 | PM\nLate vendor delivery | 3 | 2 | Buyer\nData breach | 1 | 5 | Security"), sel("format", "Result", "json", [("json", "Register on screen"), ("svg", "Matrix as SVG"), ("png", "Matrix as PNG")])], None, "json|svg|png")
def risk_matrix_score_calculator(p, files_in, limits):
    risks = []
    for i, ln in enumerate(lines_of(p["risks"], cap=200), 1):
        parts = [x.strip() for x in ln.split("|")]
        if len(parts) < 3:
            raise err("INVALID_LINE", f"Line {i} ('{ln[:40]}') needs: name | likelihood | impact.")
        l_, im = _num(parts[1], f"Likelihood on line {i}", 1, 5), _num(parts[2], f"Impact on line {i}", 1, 5)
        if l_ != int(l_) or im != int(im):
            raise err("INVALID_NUMBER", f"Line {i}: likelihood and impact must be whole numbers from 1 to 5.")
        risks.append({"name": parts[0], "l": int(l_), "i": int(im), "owner": parts[3] if len(parts) > 3 else "", "score": int(l_ * im)})
    if not risks:
        raise err("EMPTY_INPUT", "Please add at least one risk.")
    ranked = sorted(risks, key=lambda r: (-r["score"], -r["i"], r["name"]))
    for n, r in enumerate(ranked, 1):
        r["id"] = f"R{n}"
    reg = [{"id": r["id"], "risk": r["name"], "likelihood": r["l"], "impact": r["i"], "score": r["score"], "rating": _rating(r["score"])[2], "owner": r["owner"]} for r in ranked]
    counts = {n: sum(1 for r in ranked if _rating(r["score"])[2] == n) for _, _, n, _ in _RATING}
    meta = {"risks": len(risks), "highestScore": ranked[0]["score"], **{k.lower(): v for k, v in counts.items()}}
    if p["format"] == "json":
        return rep(p, {"answer": f"Top risk: {ranked[0]['name']} (score {ranked[0]['score']}, {_rating(ranked[0]['score'])[2]})", "averageScore": round(sum(r["score"] for r in risks) / len(risks), 2), **{f"{k.lower()}Risks": v for k, v in counts.items()}, "register": reg}, limits)
    cell, left, top = 78, 70, 40
    W, H = left + 5 * cell + 200, top + 5 * cell + 60
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="DejaVu Sans, Arial, sans-serif"><rect width="{W}" height="{H}" fill="#ffffff"/>',
           f'<text x="{left}" y="24" font-size="16" font-weight="bold" fill="#111827">Risk matrix</text>']
    cellrisks = {}
    for r in ranked:
        cellrisks.setdefault((r["l"], r["i"]), []).append(r["id"])
    for li in range(5, 0, -1):
        for ii in range(1, 6):
            x, y = left + (ii - 1) * cell, top + (5 - li) * cell
            svg.append(f'<rect x="{x}" y="{y}" width="{cell}" height="{cell}" fill="{_rating(li * ii)[3]}" stroke="#ffffff" stroke-width="2" opacity="0.85"/>')
            ids = cellrisks.get((li, ii), [])
            for k, rid in enumerate(ids[:6]):
                svg.append(f'<text x="{x + 8 + (k % 3) * 24}" y="{y + 22 + (k // 3) * 18}" font-size="13" font-weight="bold" fill="#111827">{rid}</text>')
            if len(ids) > 6:
                svg.append(f'<text x="{x + 8}" y="{y + cell - 8}" font-size="11" fill="#111827">+{len(ids) - 6} more</text>')
    for k in range(1, 6):
        svg.append(f'<text x="{left - 10}" y="{top + (5 - k) * cell + cell / 2 + 4}" font-size="12" text-anchor="end" fill="#374151">{k}</text><text x="{left + (k - 1) * cell + cell / 2}" y="{top + 5 * cell + 18}" font-size="12" text-anchor="middle" fill="#374151">{k}</text>')
    svg.append(f'<text x="{left + 2.5 * cell}" y="{top + 5 * cell + 40}" font-size="12" text-anchor="middle" fill="#374151">Impact</text><text x="16" y="{top + 2.5 * cell}" font-size="12" text-anchor="middle" fill="#374151" transform="rotate(-90 16 {top + 2.5 * cell})">Likelihood</text>')
    lx = left + 5 * cell + 24
    svg.append(f'<text x="{lx}" y="{top + 12}" font-size="12" font-weight="bold" fill="#111827">Risks</text>')
    for k, r in enumerate(ranked[:20]):
        svg.append(f'<text x="{lx}" y="{top + 32 + k * 18}" font-size="11" fill="#111827">{r["id"]} {_html.escape(r["name"][:22])} ({r["score"]})</text>')
    svg.append("</svg>")
    s = "\n".join(svg)
    if p["format"] == "png":
        import cairosvg
        return binary(p, cairosvg.svg2png(bytestring=s.encode(), scale=2), "risk-matrix.png", "image/png", limits, meta)
    return binary(p, s.encode(), "risk-matrix.svg", "image/svg+xml", limits, meta)


# ------------------------------------------------------------------ 14
@tool(CAT, "decision-weighted-scoring-matrix", "plan", "Decision Weighted Scoring Matrix", "ឧបករណ៍ម៉ាទ្រីសដាក់ពិន្ទុជម្រើសតាមទម្ងន់",
      "Rank options by scoring them against weighted criteria, with a clear winner, margins and each criterion's contribution.",
      "ចាត់ថ្នាក់ជម្រើសដោយដាក់ពិន្ទុតាមលក្ខណៈវិនិច្ឆ័យដែលមានទម្ងន់ ជាមួយអ្នកឈ្នះច្បាស់លាស់ គម្លាត និងការរួមចំណែករបស់លក្ខណៈវិនិច្ឆ័យនីមួយៗ។",
      [area("criteria", "Criteria (name | weight)", "Price | 3\nQuality | 5\nSpeed | 2"), area("scores", "Scores (CSV: option, then one score per criterion in the same order)", "option,Price,Quality,Speed\nVendor A,8,6,7\nVendor B,5,9,6\nVendor C,9,5,9"), num("scale", "Highest possible score", 10.0, 1, 1000)])
def decision_weighted_scoring_matrix(p, files_in, limits):
    crit = []
    for i, ln in enumerate(lines_of(p["criteria"], cap=30), 1):
        n, w = _split(ln, 2, "name | weight")[:2]
        crit.append((n, _num(w, f"The weight on line {i}", 0, 1e6)))
    if not crit or sum(w for _, w in crit) <= 0:
        raise err("NO_CRITERIA", "Add at least one criterion with a weight above zero.")
    heads, rows = parse_table(p["scores"], header=True, min_cols=2, label="scores")
    if len(heads) - 1 != len(crit):
        raise err("COLUMN_MISMATCH", f"There are {len(crit)} criteria but {len(heads) - 1} score columns.")
    tw = sum(w for _, w in crit)
    res = []
    for n, r in enumerate(rows, 2):
        sc = [_num(v, f"The score on row {n}", 0, p["scale"]) for v in r[1:len(crit) + 1]]
        if len(sc) < len(crit):
            raise err("COLUMN_MISMATCH", f"Row {n} has fewer scores than criteria.")
        contrib = [s * w / tw for s, (_, w) in zip(sc, crit)]
        tot = sum(contrib)
        res.append({"option": str(r[0]).strip(), "score": tot, "pct": tot / p["scale"] * 100, "contrib": contrib})
    if len(res) < 2:
        raise err("TOO_FEW", "Add at least two options to compare.")
    res.sort(key=lambda r: -r["score"])
    table = [{"rank": i + 1, "option": r["option"], f"weighted score (of {p['scale']:g})": f"{r['score']:.2f}", "percent": f"{r['pct']:.1f}%", "behind winner": f"{res[0]['score'] - r['score']:.2f}", **{n: f"{c:.2f}" for (n, _), c in zip(crit, r["contrib"])}} for i, r in enumerate(res)]
    gap = res[0]["score"] - res[1]["score"]
    return rep(p, {"answer": f"{res[0]['option']} wins with {res[0]['score']:.2f} of {p['scale']:g}", "winner": res[0]["option"], "winnerScore": f"{res[0]['score']:.2f}", "marginOverSecond": f"{gap:.2f}", "closeCall": "yes: under 5% of the scale" if gap / p["scale"] < 0.05 else "no",
                   "weights": ", ".join(f"{n} {w / tw * 100:.0f}%" for n, w in crit), "ranking": table}, limits)


# ================================================================== top-up: tools 15-20
@tool(CAT, "pomodoro-session-log-calculator", "plan", "Pomodoro Session Planner & Log", "ឧបករណ៍គ្រោង និងកត់ត្រា Pomodoro",
      "Plan a run of pomodoros with short and long breaks: get the clock times of every block, the finish time and your focus ratio.",
      "គ្រោងស៊េរី pomodoro ជាមួយការសម្រាកខ្លី និងវែង៖ ទទួលបានម៉ោងនៃប្លុកនីមួយៗ ម៉ោងបញ្ចប់ និងសមាមាត្រផ្តោតអារម្មណ៍។",
      [num("count", "Pomodoros to do", 8, 1, 40), num("work", "Focus minutes", 25, 5, 120), num("short_break", "Short break (min)", 5, 1, 60), num("long_break", "Long break (min)", 15, 1, 120), num("long_every", "Long break after every N pomodoros", 4, 2, 12),
       text("start", "Start time (HH:MM)", "09:00", "09:00", "09:00"), text("task", "Task name (optional)", "Write the report", "", "Write the report")])
def pomodoro_session_log_calculator(p, files_in, limits):
    t = _hm(p["start"], "Start time")
    if t >= 24 * 60:
        raise err("INVALID_TIME", "Start time must be before 24:00.")
    fmt = lambda m: f"{(m // 60) % 24:02d}:{m % 60:02d}" + (" (+1 day)" if m >= 24 * 60 else "")
    plan, work, brk, cur = [], 0, 0, t
    for i in range(1, p["count"] + 1):
        plan.append({"block": f"Pomodoro {i}", "from": fmt(cur), "to": fmt(cur + p["work"])})
        cur += p["work"]
        work += p["work"]
        if i < p["count"]:
            b = p["long_break"] if i % p["long_every"] == 0 else p["short_break"]
            plan.append({"block": "Long break" if i % p["long_every"] == 0 else "Short break", "from": fmt(cur), "to": fmt(cur + b)})
            cur += b
            brk += b
    total = cur - t
    return rep(p, {"answer": f"{p['count']} pomodoros take {total // 60}h {total % 60}m, finishing at {fmt(cur)}", "focusMinutes": work, "breakMinutes": brk, "totalMinutes": total, "finish": fmt(cur), "focusRatio": f"{work / total * 100:.1f}%", "longBreaks": (p["count"] - 1) // p["long_every"], "task": p["task"].strip(), "schedule": plan}, limits)


@tool(CAT, "kanban-wip-limit-throughput-calculator", "plan", "Kanban WIP Limit & Throughput Calculator", "ឧបករណ៍គណនាដែនកំណត់ WIP និងបរិមាណចេញរបស់ Kanban",
      "Use Little's Law to link work in progress, throughput and cycle time, and check your board columns against their WIP limits.",
      "ប្រើច្បាប់ Little ដើម្បីភ្ជាប់ការងារកំពុងធ្វើ បរិមាណចេញ និងរយៈពេលវដ្ត ហើយពិនិត្យជួរឈរក្តារ Kanban ទល់នឹងដែនកំណត់ WIP។",
      [sel("solve", "Find", "cycle", [("cycle", "Average cycle time"), ("wip", "WIP needed"), ("throughput", "Throughput")]), num("wip", "Work in progress (cards)", 12.0, 0.01, 100000), num("throughput", "Throughput (cards finished per week)", 4.0, 0.01, 100000), num("cycle", "Average cycle time (weeks)", 3.0, 0.01, 1000),
       area("columns", "Board columns (name | cards now | WIP limit)", "To do | 14 | 0\nDoing | 5 | 3\nReview | 2 | 3\nDone | 40 | 0", required=False)])
def kanban_wip_limit_throughput_calculator(p, files_in, limits):
    w, th, ct = p["wip"], p["throughput"], p["cycle"]
    if p["solve"] == "cycle":
        ct = w / th
    elif p["solve"] == "wip":
        w = th * ct
    else:
        th = w / ct
    out = {"answer": f"Cycle time {ct:.2f} weeks ({ct * 7:.1f} days), WIP {w:.2f}, throughput {th:.2f} per week", "solved": p["solve"], "wip": round(w, 2), "throughputPerWeek": round(th, 2), "cycleTimeWeeks": round(ct, 2), "cycleTimeDays": round(ct * 7, 1), "tip": "To finish work faster, lower WIP. Little's Law: cycle time = WIP / throughput."}
    cols, breaches = [], 0
    for i, ln in enumerate(lines_of(p["columns"], cap=30), 1):
        parts = _split(ln, 3, "name | cards now | WIP limit (0 = no limit)")
        n, lim = int(_num(parts[1], f"Cards on line {i}", 0, 100000)), int(_num(parts[2], f"The limit on line {i}", 0, 100000))
        st = "no limit" if lim == 0 else ("OVER the limit" if n > lim else "at the limit" if n == lim else "ok")
        breaches += st.startswith("OVER")
        cols.append({"column": parts[0], "cards": n, "limit": lim or "none", "status": st})
    if cols:
        out["columns"] = cols
        out["limitsBroken"] = breaches
    return rep(p, out, limits)


@tool(CAT, "meeting-cost-calculator", "plan", "Meeting Cost Calculator", "ឧបករណ៍គណនាថ្លៃប្រជុំ",
      "See what a meeting really costs in salary time, per minute, per year if it repeats, and what you save by trimming it.",
      "មើលថាតើកិច្ចប្រជុំចំណាយអស់ប៉ុន្មានជាពេលវេលាប្រាក់ខែ ក្នុងមួយនាទី ក្នុងមួយឆ្នាំបើធ្វើដដែលៗ និងអ្វីដែលអ្នកសន្សំបានពេលកាត់បន្ថយ។",
      [area("people", "Attendees (role | how many | cost per hour)", "Manager | 2 | 60\nDeveloper | 5 | 40"), num("minutes", "Meeting length (minutes)", 60, 1, 1440), num("per_week", "Times per week", 1.0, 0.1, 50), num("weeks", "Weeks per year", 48, 1, 52), num("trim", "Minutes you could cut", 15, 0, 1440), text("currency", "Currency symbol", "$", "$", "$")])
def meeting_cost_calculator(p, files_in, limits):
    hourly, heads, rows = 0.0, 0, []
    for i, ln in enumerate(lines_of(p["people"], cap=50), 1):
        parts = _split(ln, 3, "role | how many | cost per hour")
        n, r = int(_num(parts[1], f"The number on line {i}", 1, 10000)), _num(parts[2], f"The rate on line {i}", 0, 100000)
        hourly += n * r
        heads += n
        rows.append({"role": parts[0], "people": n, "cost per hour": f"{r:g}"})
    if not rows:
        raise err("EMPTY_INPUT", "Please add at least one attendee line.")
    if p["trim"] > p["minutes"]:
        raise err("INVALID_TRIM", "You cannot cut more minutes than the meeting lasts.")
    cur = p["currency"].strip()
    one = hourly * p["minutes"] / 60
    yearly = one * p["per_week"] * p["weeks"]
    saved = hourly * p["trim"] / 60 * p["per_week"] * p["weeks"]
    return rep(p, {"answer": f"One meeting costs {cur}{one:,.2f}; {cur}{yearly:,.2f} a year", "attendees": heads, "costPerHourOfRoom": f"{hourly:.2f}", "costPerMinute": f"{hourly / 60:.2f}", "costPerMeeting": f"{one:.2f}", "costPerYear": f"{yearly:.2f}", "meetingsPerYear": round(p["per_week"] * p["weeks"], 1),
                   "personHoursPerYear": round(heads * p["minutes"] / 60 * p["per_week"] * p["weeks"], 1), "savedPerYearByTrimming": f"{saved:.2f}", "roles": rows}, limits)


@tool(CAT, "story-point-velocity-forecaster", "plan", "Story Point Velocity Forecaster", "ឧបករណ៍ព្យាករណ៍ Story Point តាមល្បឿន",
      "Forecast when a backlog will be done from past sprint velocities, with best, likely and worst-case finish dates.",
      "ព្យាករណ៍ពេលដែល backlog នឹងបញ្ចប់ ពីល្បឿនស្ព្រីនកន្លងមក ជាមួយកាលបរិច្ឆេទបញ្ចប់ល្អបំផុត ទំនង និងអាក្រក់បំផុត។",
      [num("remaining", "Story points left in the backlog", 100, 1, 1000000), area("velocities", "Past velocities (points, comma or line separated)", "20, 25, 15, 20"), num("window", "Use the last N sprints", 4, 1, 20), num("sprint_weeks", "Sprint length (weeks)", 2, 1, 6),
       text("start", "Next sprint starts (YYYY-MM-DD)", "2027-01-04", "2027-01-04", "2027-01-04")])
def story_point_velocity_forecaster(p, files_in, limits):
    vel = [_num(x, "A velocity", 0, 10000) for x in p["velocities"].replace("\n", ",").replace(";", ",").split(",") if x.strip()]
    if not vel:
        raise err("EMPTY_INPUT", "Please enter at least one past velocity.")
    use = vel[-p["window"]:]
    if min(use) <= 0:
        raise err("INVALID_VELOCITY", "Velocities must be above zero to make a forecast.")
    d0 = _date(p["start"], "The start date")
    avg = sum(use) / len(use)
    sc = {}
    for nm, v in (("best", max(use)), ("likely", avg), ("worst", min(use))):
        n = math.ceil(p["remaining"] / v)
        sc[nm] = {"velocity": round(v, 2), "sprints": n, "finish": str(d0 + dt.timedelta(weeks=n * p["sprint_weeks"]))}
    return rep(p, {"answer": f"About {sc['likely']['sprints']} sprints; likely done by {sc['likely']['finish']}", "sprintsUsed": len(use), "averageVelocity": round(avg, 2), "best": sc["best"], "likely": sc["likely"], "worst": sc["worst"], "spreadSprints": sc["worst"]["sprints"] - sc["best"]["sprints"],
                   "note": "A forecast, not a promise. Re-run it after each sprint."}, limits)


@tool(CAT, "retrospective-action-board-formatter", "docs", "Retrospective Action Board Formatter", "ឧបករណ៍រៀបចំក្តារសកម្មភាពពិនិត្យឡើងវិញ",
      "Sort sprint retrospective notes into What went well, What to improve and Action items with owners and due dates, as Markdown, HTML or CSV.",
      "តម្រៀបកំណត់ត្រាពិនិត្យស្ព្រីនទៅជា អ្វីដែលល្អ អ្វីដែលត្រូវកែលម្អ និងសកម្មភាព ជាមួយអ្នកទទួលខុសត្រូវ និងកាលកំណត់ ជា Markdown HTML ឬ CSV។",
      [area("notes", "Notes (+ went well, - to improve, > action | owner | due date)", "+ Demos were clear\n+ Fast deploys\n- Code reviews are slow\n- Too many meetings\n> Set a 24h review rule | Dara | 2027-01-15\n> Cancel the Friday sync | Maly | 2027-01-08"), text("sprint", "Sprint name", "Sprint 14", "Sprint", "Sprint 14"),
       sel("format", "Result", "md", [("md", "Markdown file"), ("html", "HTML file"), ("csv", "CSV file (actions)"), ("json", "Report on screen")])], None, "md|html|csv|json")
def retrospective_action_board_formatter(p, files_in, limits):
    good, bad, acts = [], [], []
    for i, ln in enumerate(lines_of(p["notes"], cap=300), 1):
        t = ln.strip()
        if t[0] == "+":
            good.append(t[1:].strip())
        elif t[0] == "-":
            bad.append(t[1:].strip())
        elif t[0] == ">":
            parts = [x.strip() for x in t[1:].split("|")] + ["", ""]
            if not parts[0]:
                raise err("INVALID_LINE", f"Line {i}: an action needs some text after >.")
            if parts[2]:
                _date(parts[2], f"The due date on line {i}")
            acts.append({"action": parts[0], "owner": parts[1] or "Unassigned", "due": parts[2] or "No date"})
        else:
            raise err("INVALID_LINE", f"Line {i} ('{t[:30]}') must start with +, - or >.")
    if not (good or bad or acts):
        raise err("EMPTY_INPUT", "Please add some notes.")
    s = p["sprint"].strip() or "Retrospective"
    meta = {"wentWell": len(good), "toImprove": len(bad), "actions": len(acts), "unassigned": sum(1 for a in acts if a["owner"] == "Unassigned"), "improveWithoutAction": max(0, len(bad) - len(acts))}
    md = f"# {s} retrospective\n\n## What went well\n" + "".join(f"- {x}\n" for x in good) + "\n## What to improve\n" + "".join(f"- {x}\n" for x in bad) + "\n## Action items\n\n| Done | Action | Owner | Due |\n|---|---|---|---|\n" + "".join(f"| [ ] | {a['action']} | {a['owner']} | {a['due']} |\n" for a in acts)
    if p["format"] == "md":
        return binary(p, md.encode(), "retro-board.md", "text/markdown", limits, meta)
    if p["format"] == "html":
        e = _html.escape
        h = f"<h1>{e(s)} retrospective</h1>\n<h2>What went well</h2>\n<ul>" + "".join(f"<li>{e(x)}</li>" for x in good) + "</ul>\n<h2>What to improve</h2>\n<ul>" + "".join(f"<li>{e(x)}</li>" for x in bad) + "</ul>\n<h2>Action items</h2>\n<table><tr><th>Action</th><th>Owner</th><th>Due</th></tr>" + "".join(f"<tr><td>{e(a['action'])}</td><td>{e(a['owner'])}</td><td>{e(a['due'])}</td></tr>" for a in acts) + "</table>\n"
        return binary(p, h.encode(), "retro-board.html", "text/html", limits, meta)
    if p["format"] == "csv":
        b = io.StringIO()
        w = _csv.writer(b, lineterminator="\n")
        w.writerow(["Action", "Owner", "Due", "Done"])
        w.writerows([[a["action"], a["owner"], a["due"], "no"] for a in acts])
        return binary(p, b.getvalue().encode(), "retro-actions.csv", "text/csv", limits, meta)
    return rep(p, {"answer": f"{len(good)} good, {len(bad)} to improve, {len(acts)} actions", **meta, "actionItems": acts, "markdown": md.rstrip()}, limits)


@tool(CAT, "swot-analysis-matrix-pdf", "print", "SWOT Analysis Matrix PDF", "ឧបករណ៍បង្កើតតារាង SWOT PDF",
      "Turn your strengths, weaknesses, opportunities and threats into a clean two-by-two SWOT matrix PDF for printing or sharing.",
      "បំលែងចំណុចខ្លាំង ចំណុចខ្សោយ ឱកាស និងការគំរាមកំហែងរបស់អ្នក ទៅជាតារាង SWOT 2x2 PDF ស្អាតសម្រាប់បោះពុម្ព ឬចែករំលែក។",
      [text("title", "Title", "SWOT: New cafe", "Title", "SWOT: New cafe"), area("strengths", "Strengths (one per line)", "Prime location\nExperienced barista"), area("weaknesses", "Weaknesses (one per line)", "Small budget\nNo online presence"), area("opportunities", "Opportunities (one per line)", "Growing tourism\nOffice delivery"),
       area("threats", "Threats (one per line)", "New competitor nearby\nRising rent"), sel("orientation", "Page", "landscape", [("landscape", "Landscape"), ("portrait", "Portrait")]), PAPER_OPT], None, "pdf")
def swot_analysis_matrix_pdf(p, files_in, limits):
    quads = [("Strengths", "strengths", "#16A34A"), ("Weaknesses", "weaknesses", "#DC2626"), ("Opportunities", "opportunities", "#2563EB"), ("Threats", "threats", "#D97706")]
    data = {k: lines_of(p[k], cap=12 + 1) for _, k, _ in quads}
    if not any(data.values()):
        raise err("EMPTY_INPUT", "Please add at least one item in any box.")
    if any(len(v) > 12 for v in data.values()):
        raise err("TOO_MANY_ITEMS", "Each box can hold at most 12 items.")
    pg = _paper(p["paper"])
    W, H = (max(pg), min(pg)) if p["orientation"] == "landscape" else (min(pg), max(pg))
    buf = io.BytesIO()
    c = rl.Canvas(buf, pagesize=(W, H))
    m = 14 * MM
    c.setFont(_BOLD, 18)
    c.drawString(m, H - m - 4, (p["title"].strip() or "SWOT analysis")[:70])
    top = H - m - 14 * MM
    bw, bh = (W - 2 * m - 6 * MM) / 2, (top - m - 6 * MM) / 2
    for i, (lab, k, col) in enumerate(quads):
        x, y = m + (i % 2) * (bw + 6 * MM), top - (i // 2 + 1) * bh - (i // 2) * 6 * MM
        rgb = hex_color(col)
        c.setFillColor(rgb)
        c.rect(x, y + bh - 9 * MM, bw, 9 * MM, stroke=0, fill=1)
        c.setFillColorRGB(1, 1, 1)
        c.setFont(_BOLD, 12)
        c.drawString(x + 4 * MM, y + bh - 6.3 * MM, lab)
        c.setStrokeColor(rgb)
        c.setLineWidth(1.2)
        c.rect(x, y, bw, bh, stroke=1, fill=0)
        c.setFillColorRGB(0.1, 0.1, 0.12)
        c.setFont(_FONT, 10)
        yy = y + bh - 15 * MM
        for it in data[k]:
            for j, part in enumerate(simple_split(it, _FONT, 10, bw - 12 * MM)):
                if yy < y + 3 * MM:
                    break
                c.drawString(x + 4 * MM + (0 if j == 0 else 3 * MM), yy, ("- " if j == 0 else "") + part)
                yy -= 13
    c.save()
    return binary(p, buf.getvalue(), "swot-analysis.pdf", "application/pdf", limits, {"strengths": len(data["strengths"]), "weaknesses": len(data["weaknesses"]), "opportunities": len(data["opportunities"]), "threats": len(data["threats"]), "pages": 1})


def simple_split(s, font, size, width):
    from reportlab.lib.utils import simpleSplit
    return simpleSplit(s, font, size, width) or [""]
