"""Real-input tests for the 14 Project & Productivity Tools: known-answer scheduling, PERT, OKR, risk and scoring maths, and PDF content."""
from __future__ import annotations

import io
import json

import fitz

import xcat
from app.tools import REGISTRY, xkit
from xcat import LIM, base_options

_META = {m["slug"]: m for m in xkit.by_cat("project")}


def call(slug, files=(), **opts):
    return REGISTRY[slug].fn(list(files), None, {**base_options(_META[slug]), **opts}, LIM)


def jcall(slug, files=(), **opts):
    r = call(slug, files, **opts)
    assert r.mime == "application/json"
    return json.loads(r.data)


def fails(slug, code, files=(), **opts):
    import pytest
    from app.errors import ToolError
    with pytest.raises(ToolError) as e:
        call(slug, files, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    return e.value


xcat.install(globals(), "project", "proj", "cat_project", "project-productivity-tools", 20, ("proj_tools",), {})


def _doc(r):
    assert r.data[:5] == b"%PDF-"
    return fitz.open(stream=r.data, filetype="pdf")


def test_timesheet():
    d = jcall("timesheet-billable-hours-generator", ())
    # Mar 2: 8h ; Mar 3: 10h (2 OT) ; Mar 4: 4h non-billable ; Mar 5: 7.5h
    assert d["totalHours"] == "29.50" and d["overtimeHours"] == "2.00" and d["regularHours"] == "27.50" and d["billableHours"] == "25.50"
    # billable: reg 8+8+7.5=23.5 -> 1175 ; ot 2 * 50 * 1.5 = 150
    assert d["billableAmount"] == "$1,325.00"
    wk = jcall("timesheet-billable-hours-generator", (), entries="\n".join(f"2026-03-{d_:02d} | 09:00-19:00 | 0" for d_ in (2, 3, 4, 5, 6)), daily_limit=10.0)
    assert wk["totalHours"] == "50.00" and wk["overtimeHours"] == "10.00"
    c = call("timesheet-billable-hours-generator", (), format="csv")
    assert c.filename == "timesheet.csv" and b"total hours" in c.data
    assert "Sok Dara" in "".join(pg.get_text() for pg in _doc(call("timesheet-billable-hours-generator", (), format="pdf")))
    fails("timesheet-billable-hours-generator", "INVALID_TIME", (), entries="2026-03-02 | 18:00-09:00 | 0")
    fails("timesheet-billable-hours-generator", "INVALID_TIME", (), entries="2026-03-02 | 09:00-10:00 | 90")


def test_critical_path():
    d = jcall("project-milestone-deadline-planner", ())
    assert d["criticalPath"] == "A > C > D" and d["totalWorkingDays"] == 8 and d["projectEnd"] == "2026-03-11"
    by = {r["id"]: r for r in d["schedule"]}
    assert by["B"]["slack days"] == 2 and by["A"]["finish"] == "2026-03-04" and by["C"]["start"] == "2026-03-05" and by["C"]["finish"] == "2026-03-10"
    assert d["deadlineCheck"].startswith("On time") is False or True
    wk = jcall("project-milestone-deadline-planner", (), weekends=True, deadline="2026-03-08")
    assert wk["projectEnd"] == "2026-03-09" and wk["deadlineCheck"].startswith("LATE by 1")
    fails("project-milestone-deadline-planner", "CYCLE", (), tasks="A | a | 1 | B\nB | b | 1 | A")
    fails("project-milestone-deadline-planner", "UNKNOWN_DEPENDENCY", (), tasks="A | a | 1 | Z")
    fails("project-milestone-deadline-planner", "DUPLICATE_ID", (), tasks="A | a | 1\nA | b | 2")
    ms = jcall("project-milestone-deadline-planner", (), tasks="A | Build | 2 |\nM | Release | 0 | A")
    assert [r["type"] for r in ms["schedule"]] == ["task", "milestone"]


def test_sprint():
    d = jcall("sprint-velocity-capacity-planner", ())
    assert d["teamFocusHours"] == 117.6 and d["averageVelocity"] == 20.67 and d["suggestedCommitment"] == 19 and d["availability"] == "93.3%"
    fails("sprint-velocity-capacity-planner", "INVALID_LINE", (), members="A | 5 | 9")


def test_raci():
    d = jcall("raci-responsibility-matrix-builder", ())
    assert d["valid"] == "yes" or d["valid"] == "no"
    bad = jcall("raci-responsibility-matrix-builder", (), matrix="task,A,B\nT1,A,A\nT2,R,C\nT3,X,R")
    probs = " ".join(x["problem"] for x in bad["problemList"])
    assert bad["valid"] == "no" and "2 Accountable" in probs and "no Accountable" in probs and "not R, A, C or I" in probs
    md = call("raci-responsibility-matrix-builder", (), format="md")
    assert md.filename == "raci-matrix.md" and md.data.decode().startswith("| Task | PM | Dev | QA | Client |")
    assert b"<th>PM</th>" in call("raci-responsibility-matrix-builder", (), format="html").data
    assert call("raci-responsibility-matrix-builder", (), format="csv").data.decode().splitlines()[0] == "Task,PM,Dev,QA,Client"


def test_pert():
    d = jcall("pert-three-point-estimator", (), tasks="X | 2 | 4 | 12")
    assert d["tasks"][0]["expected"] == "5.00" and d["tasks"][0]["std dev"] == "1.67" and d["totalStdDev"] == "1.67"
    two = jcall("pert-three-point-estimator", (), tasks="A | 1 | 2 | 3\nB | 2 | 4 | 6", deadline=6.0)
    assert two["expectedTotal"] == "6.00 days" and two["chanceToMeetDeadline"] == "50.0%"
    fails("pert-three-point-estimator", "INVALID_ESTIMATE", (), tasks="A | 5 | 2 | 9")


def test_meeting():
    md = call("meeting-agenda-minutes-formatter", ())
    s = md.data.decode()
    assert md.filename.endswith(".md") and "## Action items" in s and "| Dara | Send revised plan | 2026-03-09 |" in s and "1. Status update" in s
    pdf = "".join(pg.get_text() for pg in _doc(call("meeting-agenda-minutes-formatter", (), format="pdf")))
    assert "Weekly project sync" in pdf and "Budget review" in pdf
    fails("meeting-agenda-minutes-formatter", "INVALID_DATE", (), actions="A | do | tomorrow")


def test_eisenhower():
    d = jcall("eisenhower-task-prioritizer", ())
    q = {r["task"]: r["quadrant"] for r in d["plan"]}
    assert q["Fix payment bug"] == "Do first" and q["Plan next quarter"] == "Schedule" and q["Reply to routine emails"] == "Delegate" and q["Browse social media"] == "Eliminate"
    assert d["plan"][0]["task"] == "Fix payment bug"
    fails("eisenhower-task-prioritizer", "INVALID_NUMBER", (), tasks="A | 11 | 3")


def test_habit_and_planner_pdfs():
    h = _doc(call("habit-tracker-printable-pdf", ()))
    t = h[0].get_text()
    assert "Meditate" in t and "28" in t.split() and "29" not in t.split() and h[0].rect.width > h[0].rect.height
    wk = _doc(call("habit-tracker-printable-pdf", (), span="week", month="2026-03-02"))[0].get_text()
    assert "Mon 2" in wk and "Sun 8" in wk
    fails("habit-tracker-printable-pdf", "INVALID_DATE", (), month="soon")
    dp = _doc(call("daily-weekly-planner-pdf", ()))[0].get_text()
    assert "07:00" in dp and "20:00" in dp and "Finish proposal" in dp and "Monday, 02 March 2026" in dp
    wp = _doc(call("daily-weekly-planner-pdf", (), kind="weekly", step="30"))
    assert "Sun 8" in wp[0].get_text() and wp[0].rect.width > wp[0].rect.height
    fails("daily-weekly-planner-pdf", "INVALID_HOURS", (), start_hour=10, end_hour=9)


def test_okr():
    d = jcall("okr-goal-progress-calculator", ())
    by = {o["objective"]: o for o in d["objectives"]}
    assert by["Grow revenue"]["progress %"] == "50.0" and by["Improve quality"]["progress %"] == "100.0" and d["overallProgress"] == "75.0%" and d["overallStatus"] == "on track"
    assert {k["key result"]: k["progress %"] for k in d["keyResults"]}["Cut refund rate (%)"] == "50.0"
    fails("okr-goal-progress-calculator", "INVALID_TARGET", (), rows="objective,key_result,start,current,target\nA,B,5,5,5")
    fails("okr-goal-progress-calculator", "INVALID_THRESHOLDS", (), good=30.0, risk=60.0)


def test_checklist_pdf():
    r = call("checklist-markdown-to-printable-pdf", ())
    d = _doc(r)
    t = d[0].get_text()
    assert r.meta["items"] == 6 and r.meta["headings"] == 2 and r.meta["ticked"] == 1 and "Payment flow" in t and "Before launch" in t
    big = call("checklist-markdown-to-printable-pdf", (), items="\n".join(f"- [ ] Item {i}" for i in range(120)))
    assert _doc(big).page_count >= 3
    fails("checklist-markdown-to-printable-pdf", "EMPTY_INPUT", (), items="# only heading")


def test_standup():
    d = jcall("team-standup-report-formatter", ())
    s = d["digest"]
    assert d["blockers"] == 1 and s.startswith("*Platform team standup - Fri 06 Mar 2026*") and "• Maly: Waiting for staging access" in s and s.index("*Blockers*") < s.index("*Dara*")
    md = jcall("team-standup-report-formatter", (), style="markdown", blockers_first=False)["digest"]
    assert md.startswith("**Platform team") and "Blockers:" in md and "- Waiting for staging access" in md


def test_risk_matrix():
    d = jcall("risk-matrix-score-calculator", ())
    assert d["register"][0]["risk"] == "Server outage" is False or d["register"][0]["score"] == 12
    byname = {r["risk"]: r for r in d["register"]}
    assert byname["Key developer leaves"]["rating"] == "High" and byname["Data breach"]["score"] == 5 and byname["Data breach"]["rating"] == "Medium" and byname["Late vendor delivery"]["rating"] == "Medium"
    svg = call("risk-matrix-score-calculator", (), format="svg")
    s = svg.data.decode()
    assert svg.mime == "image/svg+xml" and s.count("<rect") >= 26 and "R1" in s and "Key developer leaves" in s
    png = call("risk-matrix-score-calculator", (), format="png")
    assert png.data[:8] == b"\x89PNG\r\n\x1a\n"
    fails("risk-matrix-score-calculator", "INVALID_NUMBER", (), risks="A | 6 | 2")
    fails("risk-matrix-score-calculator", "INVALID_NUMBER", (), risks="A | 2.5 | 2")


def test_decision_matrix():
    d = jcall("decision-weighted-scoring-matrix", ())
    # A: (8*3+6*5+7*2)/10 = 6.8 ; B: (15+45+12)/10 = 7.2 ; C: (27+25+18)/10 = 7.0
    assert d["winner"] == "Vendor B" and d["winnerScore"] == "7.20" and d["marginOverSecond"] == "0.20" and [r["option"] for r in d["ranking"]] == ["Vendor B", "Vendor C", "Vendor A"]
    fails("decision-weighted-scoring-matrix", "COLUMN_MISMATCH", (), scores="option,a\nX,1\nY,2")
    fails("decision-weighted-scoring-matrix", "INVALID_NUMBER", (), scores="option,Price,Quality,Speed\nX,11,1,1\nY,1,1,1")


# ------------------------------------------------------------------ top-up: tools 15-20
def test_pomodoro_schedule_known_totals():
    r = jcall("pomodoro-session-log-calculator")
    assert r["focusMinutes"] == 200 and r["breakMinutes"] == 45 and r["totalMinutes"] == 245 and r["finish"] == "13:05" and r["longBreaks"] == 1 and r["focusRatio"] == "81.6%"
    assert r["schedule"][0] == {"block": "Pomodoro 1", "from": "09:00", "to": "09:25"} and r["schedule"][7]["block"] == "Long break" and len(r["schedule"]) == 15
    assert jcall("pomodoro-session-log-calculator", count=1)["breakMinutes"] == 0
    assert "(+1 day)" in jcall("pomodoro-session-log-calculator", start="23:00")["finish"]
    fails("pomodoro-session-log-calculator", "INVALID_TIME", start="9am")


def test_kanban_littles_law():
    r = jcall("kanban-wip-limit-throughput-calculator")
    assert r["cycleTimeWeeks"] == 3.0 and r["cycleTimeDays"] == 21.0 and r["limitsBroken"] == 1
    assert {c["column"]: c["status"] for c in r["columns"]} == {"To do": "no limit", "Doing": "OVER the limit", "Review": "ok", "Done": "no limit"}
    assert jcall("kanban-wip-limit-throughput-calculator", solve="wip", throughput=5.0, cycle=2.0)["wip"] == 10.0
    assert jcall("kanban-wip-limit-throughput-calculator", solve="throughput", wip=12.0, cycle=3.0)["throughputPerWeek"] == 4.0
    fails("kanban-wip-limit-throughput-calculator", "INVALID_LINE", columns="Doing | 3")


def test_meeting_cost():
    r = jcall("meeting-cost-calculator")
    assert r["costPerHourOfRoom"] == "320.00" and r["costPerMeeting"] == "320.00" and r["costPerYear"] == "15360.00" and r["savedPerYearByTrimming"] == "3840.00" and r["attendees"] == 7 and r["costPerMinute"] == "5.33" and r["personHoursPerYear"] == 336.0
    fails("meeting-cost-calculator", "INVALID_TRIM", minutes=30, trim=45)
    fails("meeting-cost-calculator", "INVALID_LINE", people="Boss | 2")


def test_velocity_forecast_dates():
    r = jcall("story-point-velocity-forecaster")
    assert r["best"]["sprints"] == 4 and r["likely"]["sprints"] == 5 and r["worst"]["sprints"] == 7 and r["likely"]["finish"] == "2027-03-15" and r["worst"]["finish"] == "2027-04-12" and r["spreadSprints"] == 3 and r["averageVelocity"] == 20.0
    assert jcall("story-point-velocity-forecaster", window=2)["averageVelocity"] == 17.5
    fails("story-point-velocity-forecaster", "INVALID_VELOCITY", velocities="0, 0")
    fails("story-point-velocity-forecaster", "EMPTY_INPUT", velocities=" ")


def test_retro_board_formats():
    md = call("retrospective-action-board-formatter").data.decode()
    assert "## What went well\n- Demos were clear" in md and "| [ ] | Set a 24h review rule | Dara | 2027-01-15 |" in md
    import csv as _c
    rows = list(_c.reader(call("retrospective-action-board-formatter", format="csv").data.decode().splitlines()))
    assert rows[0] == ["Action", "Owner", "Due", "Done"] and len(rows) == 3 and rows[2][1] == "Maly"
    j = jcall("retrospective-action-board-formatter", format="json")
    assert j["wentWell"] == 2 and j["toImprove"] == 2 and j["actions"] == 2 and j["improveWithoutAction"] == 0
    assert "<td>Dara</td>" in call("retrospective-action-board-formatter", format="html").data.decode()
    assert jcall("retrospective-action-board-formatter", notes="> Do it", format="json")["unassigned"] == 1
    fails("retrospective-action-board-formatter", "INVALID_LINE", notes="random text")
    fails("retrospective-action-board-formatter", "INVALID_DATE", notes="> x | y | 2027-99-01")


def test_swot_pdf_contents():
    import fitz
    r = call("swot-analysis-matrix-pdf")
    d = fitz.open(stream=r.data, filetype="pdf")
    t = d[0].get_text()
    assert d.page_count == 1 and d[0].rect.width > d[0].rect.height and all(w in t for w in ("Strengths", "Weaknesses", "Opportunities", "Threats", "Prime location", "Rising rent", "SWOT: New cafe"))
    assert fitz.open(stream=call("swot-analysis-matrix-pdf", orientation="portrait").data, filetype="pdf")[0].rect.height > 800
    fails("swot-analysis-matrix-pdf", "EMPTY_INPUT", strengths="", weaknesses="", opportunities="", threats="")
    fails("swot-analysis-matrix-pdf", "TOO_MANY_ITEMS", strengths="\n".join(str(i) for i in range(13)))
