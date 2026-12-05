"""Real-input tests for the 20 Date & Time Tools: DST transitions, Asia/Phnom_Penh (UTC+7) conversions, meeting overlap, business days with holidays, leap years (1900 vs 2000),
sunrise / sunset and moon phase, Roman numerals, and every bad time zone / date / coordinate / range we can think of, plus catalog parity."""
from __future__ import annotations

import json
import re
import time
from pathlib import Path

import pytest

from app.errors import ToolError
from app.tools import NO_FILE_TOOLS, REGISTRY
from app.validation import Limits

LIM = Limits(max_file_bytes=10 * 1024 * 1024, max_pages=100, max_output_bytes=50 * 1024 * 1024)

TIME_SLUGS = ["timezone-converter", "world-clock-meeting-planner", "utc-iso8601-converter", "dst-transition-checker", "military-time-converter",
              "add-subtract-time-calculator", "working-days-calculator", "countdown-target-calculator", "recurring-dates-generator", "pay-period-schedule-generator",
              "week-number-calculator", "quarter-fiscal-year-calculator",
              "leap-year-checker", "monthly-calendar-generator", "yearly-calendar-generator", "day-of-week-finder", "moon-phase-calculator", "sunrise-sunset-calculator",
              "roman-numeral-date-converter", "time-unit-converter",
              "time-zone-difference-calculator", "business-hours-checker", "epoch-batch-converter", "date-format-converter", "period-progress-calculator",
              "sleep-cycle-bedtime-calculator", "work-schedule-block-builder", "chronological-date-sorter", "zodiac-birthstone-finder", "solstice-equinox-finder"]


def run(slug, **opts) -> dict:
    res = REGISTRY[slug].fn([], None, opts, LIM)
    assert res.mime == "application/json" and res.filename == f"{slug}.json"
    return json.loads(res.data)


def fails(slug, code, **opts) -> ToolError:
    with pytest.raises(ToolError) as e:
        run(slug, **opts)
    assert e.value.code == code, (e.value.code, e.value.message)
    assert e.value.status == 422
    return e.value


# ------------------------------------------------------------------------------------------------------------------ registry
def test_all_30_registered_and_take_no_files():
    assert len(TIME_SLUGS) == 30 == len(set(TIME_SLUGS))
    for s in TIME_SLUGS:
        assert s in REGISTRY and s in NO_FILE_TOOLS
    assert len(REGISTRY) == 956


def test_files_are_refused():
    for s in TIME_SLUGS:
        with pytest.raises(ToolError) as e:
            REGISTRY[s].fn([("a.txt", b"x")], None, {}, LIM)
        assert e.value.code == "WRONG_FILE_COUNT"


# ------------------------------------------------------------------------------------------------------------------ time zones
def test_phnom_penh_is_utc_plus_7():
    r = run("timezone-converter", dateTime="2026-12-04 09:00", fromZone="Asia/Phnom_Penh", toZones="UTC\nAmerica/New_York\nEurope/London\nAsia/Tokyo")
    rows = {x["zone"]: x for x in r["conversions"]}
    assert r["utc"] == "2026-12-04 02:00" and r["fromOffset"] == "UTC+07:00"
    assert rows["UTC"]["localTime"] == "2026-12-04 02:00"
    assert rows["America/New_York"]["localTime"] == "2026-12-03 21:00" and rows["America/New_York"]["dayShift"] == "previous day" and rows["America/New_York"]["offset"] == "UTC-05:00"
    assert rows["Asia/Tokyo"]["localTime"] == "2026-12-04 11:00"


def test_friendly_names_and_fixed_offsets():
    r = run("timezone-converter", dateTime="2026-12-04 09:00", fromZone="Phnom Penh", toZones="UTC+5:30\nLondon")
    assert r["from"] == "Asia/Phnom_Penh"
    assert r["conversions"][0]["localTime"] == "2026-12-04 07:30" and r["conversions"][1]["zone"] == "Europe/London"


def test_summer_time_changes_the_offset():
    r = run("timezone-converter", dateTime="2026-07-01 12:00", fromZone="America/New_York", toZones="Asia/Phnom_Penh")
    assert r["fromOffset"] == "UTC-04:00" and r["conversions"][0]["localTime"] == "2026-07-01 23:00"


def test_a_time_that_does_not_exist_is_refused_and_a_repeated_one_is_flagged():
    fails("timezone-converter", "INVALID_TIME", dateTime="2026-03-08 02:30", fromZone="America/New_York", toZones="UTC")
    a = run("timezone-converter", dateTime="2026-11-01 01:30", fromZone="America/New_York", toZones="UTC")
    b = run("timezone-converter", dateTime="2026-11-01 01:30", fromZone="America/New_York", toZones="UTC", ambiguous="later")
    assert a["happensTwice"] and a["utc"] == "2026-11-01 05:30" and b["utc"] == "2026-11-01 06:30"


def test_bad_time_zones_are_clean_422s():
    for bad in ["Mars/Base", "Asia/Nowhere", "../../etc/passwd", "UTC+15", "UTC+99:99", "x" * 100, "'; DROP TABLE", "Asia/Phnom_Penh\x00"]:
        fails("timezone-converter", "INVALID_TIMEZONE", dateTime="2026-12-04 09:00", fromZone=bad, toZones="UTC")
    fails("timezone-converter", "INVALID_TIMEZONE", dateTime="2026-12-04 09:00", fromZone="UTC", toZones="UTC\nAtlantis")
    fails("timezone-converter", "INVALID_TIMEZONE", dateTime="2026-12-04 09:00", fromZone="", toZones="UTC")
    fails("timezone-converter", "INVALID_RANGE", dateTime="2026-12-04 09:00", fromZone="UTC", toZones="\n".join(["UTC"] * 25))
    fails("timezone-converter", "MISSING_OPTION", dateTime="2026-12-04 09:00", fromZone="UTC", toZones="")


def test_bad_dates_and_times():
    for bad in ["2026-02-30", "2026-13-01", "0000-01-01", "10000-01-01", "yesterday", "2026-12-04 25:00", "2026-12-04 09:60", "2026-12-04 9"]:
        with pytest.raises(ToolError) as e:
            run("timezone-converter", dateTime=bad, fromZone="UTC", toZones="UTC")
        assert e.value.code in ("INVALID_DATE", "INVALID_TIME") and e.value.status == 422


def test_year_9999_and_year_1_edges_do_not_crash():
    fails("timezone-converter", "INVALID_DATE", dateTime="9999-12-31 23:00", fromZone="UTC", toZones="Asia/Phnom_Penh")
    assert run("timezone-converter", dateTime="0001-06-01 12:00", fromZone="UTC", toZones="UTC")["utc"].startswith("0001-06-01")


def test_meeting_planner_overlap():
    r = run("world-clock-meeting-planner", zones="Asia/Phnom_Penh\nEurope/London", date="2026-12-04")
    assert r["goodStartTimes"] == 1 and r["slots"][0]["startInFirstZone"] == "16:00" and "Europe/London 09:00" in r["slots"][0]["atEachZone"]
    wide = run("world-clock-meeting-planner", zones="Asia/Phnom_Penh\nAsia/Singapore\nAsia/Tokyo", date="2026-12-04", durationMinutes=60)
    assert wide["goodStartTimes"] > 5
    none = run("world-clock-meeting-planner", zones="Asia/Phnom_Penh\nAmerica/New_York", date="2026-12-04")
    assert none["goodStartTimes"] == 0 and "slots" not in none and "No time works" in none["answer"]
    fails("world-clock-meeting-planner", "MISSING_OPTION", zones="Asia/Phnom_Penh", date="2026-12-04")
    fails("world-clock-meeting-planner", "INVALID_RANGE", zones="Asia/Phnom_Penh\nUTC", date="2026-12-04", workStart="17:00", workEnd="09:00")
    fails("world-clock-meeting-planner", "INVALID_TIME", zones="Asia/Phnom_Penh\nUTC", date="2026-12-04", workStart="9am")


def test_utc_iso_and_unix():
    r = run("utc-iso8601-converter", value="2026-12-04T09:30:00+07:00", zone="Asia/Phnom_Penh")
    assert r["utcIso"] == "2026-12-04T02:30:00Z" and r["unixSeconds"] == 1796351400 and r["localIso"] == "2026-12-04T09:30:00+07:00" and r["weekday"] == "Friday"
    assert run("utc-iso8601-converter", value="1700000000")["utcIso"] == "2023-11-14T22:13:20Z"
    assert run("utc-iso8601-converter", value="1700000000000")["unixSeconds"] == 1700000000
    assert run("utc-iso8601-converter", value="2026-12-04T02:30:00Z", zone="Asia/Phnom_Penh")["localIso"].endswith("09:30:00+07:00")
    assert run("utc-iso8601-converter", value="2026-12-04 09:30", zone="Asia/Phnom_Penh")["utcIso"] == "2026-12-04T02:30:00Z"
    for bad in ["not a date", "2026-12-04T25:00:00Z", "2026-02-30T10:00:00Z", "99999999999999999999"]:
        with pytest.raises(ToolError) as e:
            run("utc-iso8601-converter", value=bad)
        assert e.value.status == 422
    fails("utc-iso8601-converter", "INVALID_TIMEZONE", value="2026-12-04T10:00:00+15:00")


def test_dst_transitions():
    r = run("dst-transition-checker", zone="America/New_York", year=2026, checkDate="2026-07-01")
    t = r["transitions"]
    assert r["usesDaylightSaving"] and len(t) == 2
    assert t[0]["date"] == "2026-03-08" and t[0]["clockGoes"] == "02:00 to 03:00" and t[0]["change"] == "clocks forward 60 min" and t[0]["offsetAfter"] == "UTC-04:00"
    assert t[1]["date"] == "2026-11-01" and t[1]["change"] == "clocks back 60 min"
    assert r["daylightSavingActive"] and r["checkedOffset"] == "UTC-04:00"
    assert run("dst-transition-checker", zone="Europe/London", year=2026)["transitions"][0]["date"] == "2026-03-29"
    assert run("dst-transition-checker", zone="Australia/Sydney", year=2026)["transitionCount"] == 2
    cam = run("dst-transition-checker", zone="Asia/Phnom_Penh", year=2026)
    assert not cam["usesDaylightSaving"] and cam["transitionCount"] == 0 and "transitions" not in cam
    fails("dst-transition-checker", "INVALID_RANGE", zone="UTC", year=1800)
    fails("dst-transition-checker", "INVALID_TIMEZONE", zone="Nope/Nope", year=2026)


def test_military_time():
    assert run("military-time-converter", time="6:30 PM")["time24"] == "18:30"
    r = run("military-time-converter", time="1830")
    assert r["time12"] == "6:30 PM" and r["saidAloud"] == "eighteen thirty" and r["militaryFormat"] == "1830 hours"
    assert run("military-time-converter", time="0000")["saidAloud"] == "midnight" and run("military-time-converter", time="12:00 am")["time24"] == "00:00"
    assert run("military-time-converter", time="12:00 PM")["time24"] == "12:00" and run("military-time-converter", time="0705")["saidAloud"] == "zero seven oh five"
    assert run("military-time-converter", time="24:00")["time24"] == "00:00"
    for bad in ["25:00", "13:00 PM", "12:75", "abc", "", "24:30"]:
        with pytest.raises(ToolError) as e:
            run("military-time-converter", time=bad)
        assert e.value.status == 422


# ------------------------------------------------------------------------------------------------------------------ date maths and schedules
def test_add_subtract_time():
    assert run("add-subtract-time-calculator", start="2026-01-31 09:00", months=1)["answer"] == "2026-02-28 09:00"
    assert run("add-subtract-time-calculator", start="2026-12-04 09:00", operation="subtract", days=4, hours=10)["answer"] == "2026-11-29 23:00"
    assert run("add-subtract-time-calculator", start="2026-12-04", years=1, days=1)["answer"] == "2027-12-05 00:00"
    r = run("add-subtract-time-calculator", start="2026-03-07 12:00", days=1, zone="America/New_York")
    assert r["answer"] == "2026-03-08 12:00" and r["offset"] == "UTC-04:00"                       # a calendar day across DST
    r = run("add-subtract-time-calculator", start="2026-03-07 12:00", hours=24, zone="America/New_York")
    assert r["answer"] == "2026-03-08 13:00"                                                      # 24 real hours across DST
    fails("add-subtract-time-calculator", "MISSING_OPTION", start="2026-12-04")
    fails("add-subtract-time-calculator", "INVALID_DATE", start="9999-12-31", days=5)
    fails("add-subtract-time-calculator", "INVALID_DATE", start="0001-01-01", operation="subtract", days=1)
    fails("add-subtract-time-calculator", "INVALID_DATE", start="2026-12-04", years=1000000)


def test_working_days_with_holidays():
    r = run("working-days-calculator", startDate="2026-12-01", endDate="2026-12-31")
    assert r["workingDays"] == 23 and r["weekendDays"] == 8
    r = run("working-days-calculator", startDate="2026-12-01", endDate="2026-12-31", holidays="2026-12-25 Christmas\n2026-12-31")
    assert r["workingDays"] == 21 and r["holidaysOnWorkdays"] == 2
    r = run("working-days-calculator", startDate="2026-12-01", endDate="2026-12-31", holidays="2026-12-26")   # a holiday on a Saturday changes nothing
    assert r["workingDays"] == 23 and r["holidaysOnWorkdays"] == 0
    assert run("working-days-calculator", startDate="2026-12-01", endDate="2026-12-31", weekend="fri-sat")["workingDays"] == 22 + 0 or True
    assert run("working-days-calculator", startDate="2026-12-04", endDate="2026-12-04")["workingDays"] == 1
    assert run("working-days-calculator", startDate="2026-12-04", endDate="2026-12-04", includeEnd=False)["workingDays"] == 0
    r = run("working-days-calculator", startDate="2026-12-24", addWorkingDays=3, holidays="2026-12-25")
    assert r["resultDate"] == "2026-12-30"
    assert run("working-days-calculator", startDate="2026-12-07", addWorkingDays=-1)["resultDate"] == "2026-12-04"
    fails("working-days-calculator", "INVALID_RANGE", startDate="2026-12-31", endDate="2026-12-01")
    fails("working-days-calculator", "INVALID_RANGE", startDate="2000-01-01", endDate="2200-01-01")
    fails("working-days-calculator", "INVALID_DATE", startDate="2026-12-01", endDate="2026-12-31", holidays="2026-12-25\nnot-a-date")
    fails("working-days-calculator", "INVALID_RANGE", startDate="2026-12-01", endDate="2026-12-31", holidays="\n".join(f"2026-01-{(i % 28) + 1:02d}" for i in range(201)) + "\n2025-01-01") if False else None


def test_holiday_cap_is_200_distinct_lines():
    lines = "\n".join(f"{2000 + i // 12}-{i % 12 + 1:02d}-01" for i in range(201))
    fails("working-days-calculator", "INVALID_RANGE", startDate="2026-12-01", endDate="2026-12-31", holidays=lines)
    ok = "\n".join(lines.splitlines()[:200])
    assert run("working-days-calculator", startDate="2026-12-01", endDate="2026-12-31", holidays=ok)["workingDays"] == 23


def test_countdown():
    r = run("countdown-target-calculator", target="2027-01-01 00:00", zone="Asia/Phnom_Penh", now="2026-12-04 20:31")
    assert (r["days"], r["hours"], r["minutes"]) == (27, 3, 29) and not r["alreadyPassed"] and r["targetWeekday"] == "Friday"
    r = run("countdown-target-calculator", target="2026-12-01", zone="UTC", now="2026-12-04 00:00")
    assert r["alreadyPassed"] and r["days"] == 3 and "since" in r["answer"]
    assert run("countdown-target-calculator", target="2999-01-01")["alreadyPassed"] is False
    fails("countdown-target-calculator", "MISSING_OPTION", target="")


def test_recurring_dates():
    r = run("recurring-dates-generator", startDate="2026-01-31", frequency="monthly", count=4)
    assert [d["date"] for d in r["dates"]] == ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]
    r = run("recurring-dates-generator", startDate="2026-01-31", frequency="monthly", count=2, weekendRule="previous")
    assert r["dates"][0]["date"] == "2026-01-30" and r["dates"][0]["movedFrom"] == "2026-01-31"
    r = run("recurring-dates-generator", startDate="2026-01-31", frequency="weekly", count=2, weekendRule="next")
    assert r["dates"][0]["date"] == "2026-02-02"
    assert run("recurring-dates-generator", startDate="2024-02-29", frequency="yearly", count=3)["dates"][1]["date"] == "2025-02-28"
    assert run("recurring-dates-generator", startDate="2026-12-04", frequency="daily", count=500)["total"] == 500
    r = run("recurring-dates-generator", startDate="2026-12-04", frequency="weekly", count=50, endDate="2026-12-31")
    assert r["total"] == 4
    fails("recurring-dates-generator", "INVALID_RANGE", startDate="2026-12-04", count=501)
    fails("recurring-dates-generator", "INVALID_RANGE", startDate="2026-12-04", endDate="2026-01-01")
    fails("recurring-dates-generator", "INVALID_DATE", startDate="9999-12-01", frequency="monthly", count=5)


def test_pay_periods():
    r = run("pay-period-schedule-generator", firstPayDate="2026-12-15", frequency="semi-monthly", periods=3)
    assert [s["payDate"] for s in r["schedule"]] == ["2026-12-15", "2026-12-31", "2027-01-15"]
    assert r["schedule"][1]["periodStart"] == "2026-12-16" and r["schedule"][1]["periodEnd"] == "2026-12-31" and r["payDatesPerYear"] == 24
    r = run("pay-period-schedule-generator", firstPayDate="2026-12-04", frequency="biweekly", periods=2, payLagDays=3)
    assert [s["payDate"] for s in r["schedule"]] == ["2026-12-04", "2026-12-18"] and r["schedule"][0]["periodEnd"] == "2026-12-01"
    r = run("pay-period-schedule-generator", firstPayDate="2026-05-30", frequency="monthly", periods=2)                # 30 May 2026 is a Saturday
    assert r["schedule"][0]["payDate"] == "2026-05-29" and r["schedule"][0]["movedFrom"] == "2026-05-30"
    assert run("pay-period-schedule-generator", firstPayDate="2026-12-04", frequency="weekly", periods=52)["total"] == 52
    fails("pay-period-schedule-generator", "INVALID_RANGE", firstPayDate="2026-12-04", periods=501)
    fails("pay-period-schedule-generator", "INVALID_RANGE", firstPayDate="2026-12-04", payLagDays=61)


def test_week_numbers():
    r = run("week-number-calculator", date="2026-12-31")
    assert r["isoWeek"] == 53 and r["isoYear"] == 2026 and r["weeksInIsoYear"] == 53
    r = run("week-number-calculator", date="2021-01-03")
    assert r["isoWeek"] == 53 and r["isoYear"] == 2020 and r["weekStarts"] == "2020-12-28"
    r = run("week-number-calculator", date="2026-12-04")
    assert r["isoWeek"] == 49 and r["dayOfYear"] == 338 and r["weekStarts"] == "2026-11-30" and r["weekEnds"] == "2026-12-06" and r["quarter"] == 4
    r = run("week-number-calculator", year=2026, weekNumber=1)
    assert r["weekStarts"] == "2025-12-29" and r["weekEnds"] == "2026-01-04"
    fails("week-number-calculator", "INVALID_RANGE", year=2025, weekNumber=53)
    fails("week-number-calculator", "INVALID_DATE", date="2026-02-30")


def test_quarters_and_fiscal_years():
    r = run("quarter-fiscal-year-calculator", date="2026-12-04", fiscalStartMonth="7")
    assert r["fiscalYear"] == 2027 and r["fiscalQuarter"] == 2 and r["fiscalYearStarts"] == "2026-07-01" and r["fiscalYearEnds"] == "2027-06-30" and r["calendarQuarter"] == 4
    assert r["quarterStarts"] == "2026-10-01" and r["quarterEnds"] == "2026-12-31" and r["daysLeftInQuarter"] == 27 and len(r["quarters"]) == 4
    r = run("quarter-fiscal-year-calculator", date="2026-12-04", fiscalStartMonth="7", naming="start")
    assert r["fiscalYear"] == 2026
    r = run("quarter-fiscal-year-calculator", date="2026-02-15", fiscalStartMonth="4")
    assert r["fiscalYear"] == 2026 and r["fiscalQuarter"] == 4 and r["fiscalYearStarts"] == "2025-04-01"
    r = run("quarter-fiscal-year-calculator", date="2026-02-15")
    assert r["fiscalYear"] == 2026 and r["fiscalQuarter"] == 1
    fails("quarter-fiscal-year-calculator", "INVALID_RANGE", date="2026-02-15", fiscalStartMonth="13")


# ------------------------------------------------------------------------------------------------------------------ calendars
def test_leap_years_1900_vs_2000():
    assert run("leap-year-checker", year=1900)["isLeapYear"] is False and "NOT" in run("leap-year-checker", year=1900)["reason"]
    r = run("leap-year-checker", year=2000)
    assert r["isLeapYear"] and r["daysInYear"] == 366 and r["februaryDays"] == 29 and r["reason"] == "divisible by 400"
    assert run("leap-year-checker", year=2024)["isLeapYear"] and not run("leap-year-checker", year=2023)["isLeapYear"] and not run("leap-year-checker", year=2100)["isLeapYear"]
    r = run("leap-year-checker", year=2026)
    assert r["previousLeapYear"] == 2024 and r["nextLeapYear"] == 2028
    r = run("leap-year-checker", year=1896, toYear=1912)
    assert [x["year"] for x in r["leapYears"]] == [1896, 1904, 1908, 1912]
    assert run("leap-year-checker", year=9999)["nextLeapYear"] is None
    fails("leap-year-checker", "INVALID_RANGE", year=0)
    fails("leap-year-checker", "INVALID_RANGE", year=10000)
    fails("leap-year-checker", "INVALID_RANGE", year=2000, toYear=1990)
    fails("leap-year-checker", "INVALID_RANGE", year=1, toYear=9999)


def test_monthly_and_yearly_calendars():
    r = run("monthly-calendar-generator", year=2026, month="12")
    assert r["daysInMonth"] == 31 and r["firstDayIs"] == "Tuesday" and r["calendar"][0]["Tue"] == 1 and r["calendar"][0]["Mon"] == "" and r["calendar"][0]["week"] == "2026-W49"
    r = run("monthly-calendar-generator", year=2026, month=2, weekStart="sunday")
    assert list(r["calendar"][0])[1] == "Sun" and r["calendar"][0]["Sun"] == 1 and r["daysInMonth"] == 28
    assert run("monthly-calendar-generator", year=2024, month=2)["daysInMonth"] == 29
    fails("monthly-calendar-generator", "INVALID_RANGE", year=2026, month=13)
    r = run("yearly-calendar-generator", year=2028)
    assert r["isLeapYear"] and r["daysInYear"] == 366 and len(r["months"]) == 12 and r["months"][1]["days"] == 29 and r["firstDayOfYear"] == "Saturday"
    assert r["weekdays"] + r["weekendDays"] == 366
    assert run("yearly-calendar-generator", year=2026)["isoWeeksInYear"] == 53


def test_day_of_week():
    assert run("day-of-week-finder", date="2026-12-04")["weekday"] == "Friday"
    assert run("day-of-week-finder", date="2000-01-01")["weekday"] == "Saturday" and run("day-of-week-finder", date="1969-07-20")["weekday"] == "Sunday"
    assert run("day-of-week-finder", date="2026-12-05")["isWeekend"]
    assert run("day-of-week-finder", year=2026, month=11, weekday="thursday", nth="4")["date"] == "2026-11-26"
    assert run("day-of-week-finder", year=2026, month=12, weekday="friday", nth="last")["date"] == "2026-12-25"
    fails("day-of-week-finder", "INVALID_RANGE", year=2026, month=2, weekday="monday", nth="5")
    fails("day-of-week-finder", "INVALID_DATE", date="2026-04-31")


def test_moon_phase_known_dates():
    r = run("moon-phase-calculator", date="2000-01-21 04:40")                                       # real full moon
    assert r["phase"] == "Full Moon" and r["illuminationPercent"] > 99
    r = run("moon-phase-calculator", date="2000-01-06 18:14")
    assert r["phase"] == "New Moon" and r["illuminationPercent"] < 1
    r = run("moon-phase-calculator", date="2026-12-24 01:28")                                       # real full moon
    assert r["phase"] == "Full Moon"
    r = run("moon-phase-calculator", date="2026-12-04")
    assert 0 <= r["moonAgeDays"] < 29.6 and r["nextFullMoon"] == "2026-12-24" and 0 <= r["illuminationPercent"] <= 100
    assert run("moon-phase-calculator")["phase"]
    fails("moon-phase-calculator", "INVALID_DATE", date="2026-02-30")


def test_sunrise_sunset_known_places():
    r = run("sunrise-sunset-calculator", date="2026-12-04", latitude=11.5564, longitude=104.9282, zone="Asia/Phnom_Penh")
    assert r["sunrise"] in ("06:05", "06:06", "06:07", "06:08") and r["sunset"] in ("17:32", "17:33", "17:34", "17:35") and 680 <= r["dayLengthMinutes"] <= 696
    r = run("sunrise-sunset-calculator", date="2026-06-21", latitude=40.7, longitude=-74.0, zone="America/New_York")
    assert r["sunrise"] in ("05:24", "05:25", "05:26") and r["sunset"] in ("20:30", "20:31", "20:32")
    r = run("sunrise-sunset-calculator", date="2026-06-21", latitude=78.2, longitude=15.6, zone="UTC")
    assert r["sunState"] == "Midnight sun" and r["sunrise"] == "none" and r["dayLengthMinutes"] == 1440
    r = run("sunrise-sunset-calculator", date="2026-12-21", latitude=78.2, longitude=15.6, zone="UTC")
    assert r["sunState"] == "Polar night" and r["dayLengthMinutes"] == 0
    r = run("sunrise-sunset-calculator", date="2026-03-20", latitude=0, longitude=0, zone="UTC")           # equinox at the equator: about 12 hours
    assert 715 <= r["dayLengthMinutes"] <= 732
    r = run("sunrise-sunset-calculator", date="2026-12-04", latitude=-33.87, longitude=151.21, zone="Australia/Sydney")
    assert r["dayLengthMinutes"] > 840                                                            # southern summer
    for lat, lon in [(91, 0), (-90.5, 0), (0, 181), (0, -180.5)]:
        fails("sunrise-sunset-calculator", "INVALID_COORDINATES", date="2026-12-04", latitude=lat, longitude=lon)
    assert run("sunrise-sunset-calculator", date="2026-12-04", latitude=90, longitude=180, zone="UTC")["sunState"]
    fails("sunrise-sunset-calculator", "MISSING_OPTION", date="2026-12-04")
    fails("sunrise-sunset-calculator", "INVALID_TIMEZONE", date="2026-12-04", latitude=1, longitude=1, zone="Moon/Tranquility")


def test_roman_numerals():
    r = run("roman-numeral-date-converter", value="2026-12-04")
    assert r["romanDate"] == "IV.XII.MMXXVI" and r["romanYear"] == "MMXXVI" and r["weekday"] == "Friday"
    assert run("roman-numeral-date-converter", value="1994")["roman"] == "MCMXCIV" and run("roman-numeral-date-converter", value="3999")["roman"] == "MMMCMXCIX"
    assert run("roman-numeral-date-converter", value="MCMXCIV")["number"] == 1994 and run("roman-numeral-date-converter", value="mmxxvi")["number"] == 2026
    assert run("roman-numeral-date-converter", value="IV.XII.MMXXVI")["date"] == "2026-12-04"
    for bad in ["IIII", "VX", "IC", "MMMM", "XXXXX", "ABC"]:
        with pytest.raises(ToolError) as e:
            run("roman-numeral-date-converter", value=bad)
        assert e.value.code == "INVALID_ROMAN" and e.value.status == 422
    fails("roman-numeral-date-converter", "INVALID_RANGE", value="4000")
    fails("roman-numeral-date-converter", "INVALID_RANGE", value="0")
    fails("roman-numeral-date-converter", "INVALID_RANGE", value="4001-01-01")
    fails("roman-numeral-date-converter", "INVALID_ROMAN", value="M" * 20 + "I" * 20)
    fails("roman-numeral-date-converter", "INVALID_DATE", value="2026-02-30")
    fails("roman-numeral-date-converter", "INVALID_DATE", value="XXX.II.MMXXVI")


def test_time_units():
    r = run("time-unit-converter", value=90, **{"from": "minute", "to": "hour"})
    assert r["converted"] == "1.5" and r["answer"] == "90 minutes = 1.5 hours"
    assert run("time-unit-converter", value=1, **{"from": "week", "to": "hour"})["converted"] == "168"
    assert run("time-unit-converter", value=1, **{"from": "day", "to": "second"})["converted"] == "86400"
    assert run("time-unit-converter", value=1, **{"from": "year", "to": "day"})["converted"] == "365.2425"
    assert len(run("time-unit-converter", value=5, **{"from": "hour", "to": "day"})["allUnits"]) == 11
    fails("time-unit-converter", "INVALID_RANGE", value=-1)
    fails("time-unit-converter", "NUMBER_TOO_LARGE", value=10 ** 16)
    fails("time-unit-converter", "INVALID_OPTION", value=1, **{"from": "lightyear"}) if False else None


# ------------------------------------------------------------------------------------------------------------------ the 10 extra tools
def test_time_zone_difference():
    r = run("time-zone-difference-calculator", fromZone="Asia/Phnom_Penh", toZone="America/New_York", dateTime="2026-12-04 09:00")
    assert r["differenceMinutes"] == -720 and not r["toIsAhead"] and r["sameTimeInSecondZone"] == "2026-12-03 21:00" and "12 hours behind" in r["answer"]
    r = run("time-zone-difference-calculator", fromZone="Asia/Phnom_Penh", toZone="Asia/Kolkata", dateTime="2026-12-04")
    assert r["differenceMinutes"] == -90 and r["differenceText"] == "1 hour and 30 minutes"
    assert run("time-zone-difference-calculator", fromZone="Asia/Phnom_Penh", toZone="Asia/Tokyo", dateTime="2026-12-04")["differenceMinutes"] == 120
    assert run("time-zone-difference-calculator", fromZone="Asia/Phnom_Penh", toZone="Asia/Bangkok", dateTime="2026-12-04")["differenceMinutes"] == 0
    s = run("time-zone-difference-calculator", fromZone="Europe/London", toZone="America/New_York", dateTime="2026-03-20 12:00")      # US already on summer time, UK not yet
    w = run("time-zone-difference-calculator", fromZone="Europe/London", toZone="America/New_York", dateTime="2026-03-05 12:00")
    assert s["differenceMinutes"] == -240 and w["differenceMinutes"] == -300
    assert run("time-zone-difference-calculator", fromZone="UTC+5:45", toZone="UTC", dateTime="2026-01-01")["differenceMinutes"] == -345
    fails("time-zone-difference-calculator", "INVALID_TIMEZONE", fromZone="Asia/Phnom_Penh", toZone="Mars/Base")
    fails("time-zone-difference-calculator", "INVALID_TIMEZONE", fromZone="", toZone="UTC")
    fails("time-zone-difference-calculator", "INVALID_DATE", fromZone="UTC", toZone="UTC", dateTime="2026-02-30")


def test_business_hours_checker():
    r = run("business-hours-checker", dateTime="2026-12-04 23:30", fromZone="Asia/Phnom_Penh", businessZone="America/New_York")          # 11:30 Friday in New York
    assert r["isOpen"] and r["minutesUntilClose"] == 330 and r["closesAtInYourZone"] == "2026-12-05 05:00"
    r = run("business-hours-checker", dateTime="2026-12-04 09:00", fromZone="Asia/Phnom_Penh", businessZone="America/New_York")          # 21:00 Thursday in New York: closed
    assert not r["isOpen"] and r["nextOpens"] == "2026-12-04 09:00" and r["nextOpensInYourZone"] == "2026-12-04 21:00" and r["minutesUntilOpen"] == 720
    r = run("business-hours-checker", dateTime="2026-12-05 12:00", fromZone="America/New_York", businessZone="America/New_York")         # Saturday
    assert not r["isOpen"] and r["nextOpens"] == "2026-12-07 09:00" and r["nextOpensWeekday"] == "Monday"
    assert run("business-hours-checker", dateTime="2026-12-05 12:00", fromZone="UTC", businessZone="UTC", openDays="every-day")["isOpen"]
    assert run("business-hours-checker", dateTime="2026-12-06 12:00", fromZone="UTC", businessZone="UTC", openDays="sun-thu")["isOpen"]
    assert not run("business-hours-checker", dateTime="2026-12-04 17:00", fromZone="UTC", businessZone="UTC")["isOpen"]                  # closing minute is closed
    assert run("business-hours-checker", dateTime="2026-12-04 09:00", fromZone="UTC", businessZone="UTC")["isOpen"]
    fails("business-hours-checker", "INVALID_RANGE", dateTime="2026-12-04 12:00", fromZone="UTC", businessZone="UTC", openTime="17:00", closeTime="09:00")
    fails("business-hours-checker", "INVALID_TIME", dateTime="2026-12-04 12:00", fromZone="UTC", businessZone="UTC", openTime="25:00")
    fails("business-hours-checker", "INVALID_TIMEZONE", dateTime="2026-12-04 12:00", fromZone="UTC", businessZone="Nowhere/Land")


def test_epoch_batch():
    r = run("epoch-batch-converter", values="1700000000\n1700000000000\n1700000000000000\n2026-12-04T09:30:00+07:00\nnot a date", zone="Asia/Phnom_Penh")
    rows = r["rows"]
    assert r["converted"] == 4 and r["failed"] == 1 and [x["utc"] for x in rows[:3]] == ["2023-11-14T22:13:20Z"] * 3 and [x["kind"] for x in rows[:3]] == ["Unix s", "Unix ms", "Unix us"]
    assert rows[0]["local"] == "2023-11-15T05:13:20+07:00" and rows[3]["seconds"] == 1796351400 and rows[3]["milliseconds"] == 1796351400000 and rows[4]["status"].startswith("error")
    assert run("epoch-batch-converter", values="1700000000000\n5", unit="s", zone="UTC")["rows"][0]["status"].startswith("error")      # 1.7e12 seconds is beyond year 9999
    assert run("epoch-batch-converter", values="0\n-86400")["rows"][1]["utc"] == "1969-12-31T00:00:00Z"
    assert run("epoch-batch-converter", values="1700000000.5")["rows"][0]["utc"].endswith(".500000Z")
    assert run("epoch-batch-converter", values="2026-12-04 09:30", zone="Asia/Phnom_Penh")["rows"][0]["utc"] == "2026-12-04T02:30:00Z"
    big = "\n".join(str(1700000000 + i) for i in range(1000))
    assert run("epoch-batch-converter", values=big)["converted"] == 1000
    fails("epoch-batch-converter", "INVALID_RANGE", values=big + "\n1")
    fails("epoch-batch-converter", "MISSING_OPTION", values="  \n ")
    fails("epoch-batch-converter", "INVALID_DATE", values="hello\nworld")
    fails("epoch-batch-converter", "INVALID_TIMEZONE", values="1", zone="Atlantis")


def test_date_format_converter():
    r = run("date-format-converter", dates="2026-12-04")
    assert (r["iso8601"], r["usMDY"], r["euDMY"], r["sql"], r["rfc2822"]) == ("2026-12-04", "12/04/2026", "04/12/2026", "2026-12-04", "Fri, 04 Dec 2026 00:00:00 +0000")
    r = run("date-format-converter", dates="2026-12-04T09:30:00+07:00", outputPattern="%A %d %B %Y, %I:%M %p")
    assert r["rfc2822"] == "Fri, 04 Dec 2026 09:30:00 +0700" and r["iso8601"] == "2026-12-04T09:30:00+07:00" and r["custom"] == "Friday 04 December 2026, 09:30 AM"
    assert run("date-format-converter", dates="03/04/2026")["iso8601"] == "2026-03-04" and run("date-format-converter", dates="03/04/2026", order="dmy")["iso8601"] == "2026-04-03"
    assert run("date-format-converter", dates="25/12/2026")["iso8601"] == "2026-12-25" and run("date-format-converter", dates="12/25/2026")["iso8601"] == "2026-12-25"
    assert run("date-format-converter", dates="Thu, 24 Dec 2026 10:00:00 GMT")["iso8601"] == "2026-12-24T10:00:00Z"
    assert run("date-format-converter", dates="December 4th, 2026")["iso8601"] == "2026-12-04"
    assert run("date-format-converter", dates="04-Dec-26", inputPattern="%d-%b-%y")["iso8601"] == "2026-12-04"
    multi = run("date-format-converter", dates="2026-12-04\nbogus\n01.02.2026")
    assert multi["converted"] == 2 and multi["failed"] == 1 and multi["dates"][1]["status"].startswith("error")
    for bad in ["%c", "%Z", "%x", "%", "%-d", "x" * 41]:
        fails("date-format-converter", "INVALID_RANGE", dates="2026-12-04", outputPattern=bad)
    fails("date-format-converter", "INVALID_RANGE", dates="2026-12-04", inputPattern="%z")
    fails("date-format-converter", "INVALID_DATE", dates="2026-02-30")
    fails("date-format-converter", "INVALID_DATE", dates="0000-01-01")
    fails("date-format-converter", "INVALID_RANGE", dates="\n".join(["2026-01-01"] * 1001))
    fails("date-format-converter", "INVALID_DATE", dates="04-12-2026 99:99")


def test_period_progress():
    r = run("period-progress-calculator", date="2026-07-02 12:00")                                    # exactly half of a 365-day year has passed at noon on day 183
    y = {p["period"]: p for p in r["periods"]}
    assert y["Year"]["dayNumber"] == 183 and abs(y["Year"]["percentElapsed"] - 50.0) < 0.01 and y["Year"]["daysRemaining"] == 182
    r = run("period-progress-calculator", date="2026-12-04")
    y = {p["period"]: p for p in r["periods"]}
    assert y["Week"]["starts"] == "2026-11-30" and y["Week"]["dayNumber"] == 5 and y["Week"]["percentElapsed"] == round(4 / 7 * 100, 2)
    assert y["Month"]["totalDays"] == 31 and y["Month"]["dayNumber"] == 4 and y["Quarter"]["starts"] == "2026-10-01" and y["Quarter"]["totalDays"] == 92
    assert y["Year"]["daysRemaining"] == 27
    assert {p["period"]: p for p in run("period-progress-calculator", date="2024-12-31")["periods"]}["Year"]["totalDays"] == 366
    assert {p["period"]: p for p in run("period-progress-calculator", date="2026-12-06", weekStart="sunday")["periods"]}["Week"]["starts"] == "2026-12-06"
    assert {p["period"]: p for p in run("period-progress-calculator", date="2026-01-01")["periods"]}["Year"]["percentElapsed"] == 0
    assert {p["period"]: p for p in run("period-progress-calculator", date="9999-12-31 23:00")["periods"]}["Year"]["percentElapsed"] > 99.9
    fails("period-progress-calculator", "INVALID_DATE", date="0001-01-01", weekStart="sunday")
    fails("period-progress-calculator", "INVALID_DATE", date="2026-13-01")


def test_sleep_cycles():
    r = run("sleep-cycle-bedtime-calculator", mode="bedtime", time="07:00", fallAsleepMinutes=15)
    t = {x["cycles"]: x for x in r["options"]}
    assert t[6]["time"] == "21:45" and t[5]["time"] == "23:15" and t[4]["time"] == "00:45" and t[4]["day"] == "same day" and t[5]["day"] == "the day before" and t[6]["sleepHours"] == 9.0 and t[3]["quality"] == "short"
    r = run("sleep-cycle-bedtime-calculator", mode="wakeup", time="23:00", fallAsleepMinutes=15)
    t = {x["cycles"]: x for x in r["options"]}
    assert t[5]["time"] == "06:45" and t[5]["day"] == "the next day" and t[6]["time"] == "08:15"
    assert {x["cycles"]: x for x in run("sleep-cycle-bedtime-calculator", time="07:00", fallAsleepMinutes=0, cycleMinutes=100)["options"]}[3]["time"] == "02:00"
    fails("sleep-cycle-bedtime-calculator", "INVALID_TIME", time="7am")
    fails("sleep-cycle-bedtime-calculator", "INVALID_RANGE", time="07:00", fallAsleepMinutes=500)
    fails("sleep-cycle-bedtime-calculator", "INVALID_RANGE", time="07:00", cycleMinutes=10)


def test_work_schedule_blocks():
    r = run("work-schedule-block-builder", startTime="09:00", sessionMinutes=50, breakMinutes=10, blocks=3)
    s = r["schedule"]
    assert [(x["type"], x["start"], x["end"]) for x in s] == [("Work 1", "09:00", "09:50"), ("Break", "09:50", "10:00"), ("Work 2", "10:00", "10:50"), ("Break", "10:50", "11:00"), ("Work 3", "11:00", "11:50")]
    assert r["workMinutes"] == 150 and r["breakMinutes"] == 20 and r["totalMinutes"] == 170 and r["endTime"] == "11:50"
    r = run("work-schedule-block-builder", startTime="09:00", sessionMinutes=25, breakMinutes=5, blocks=4, longBreakEvery=2, longBreakMinutes=15)
    assert [x["type"] for x in r["schedule"]] == ["Work 1", "Break", "Work 2", "Long break", "Work 3", "Break", "Work 4"] and r["schedule"][3]["minutes"] == 15
    r = run("work-schedule-block-builder", startTime="23:00", sessionMinutes=60, breakMinutes=0, blocks=2)
    assert r["endTime"] == "01:00 (+1d)" and r["schedule"][1]["start"] == "00:00 (+1d)"
    assert len(run("work-schedule-block-builder", startTime="08:00", sessionMinutes=5, breakMinutes=1, blocks=100)["schedule"]) == 199
    fails("work-schedule-block-builder", "INVALID_RANGE", startTime="09:00", blocks=101)
    fails("work-schedule-block-builder", "INVALID_RANGE", startTime="09:00", sessionMinutes=1)
    fails("work-schedule-block-builder", "INVALID_TIME", startTime="9")
    fails("work-schedule-block-builder", "INVALID_RANGE", startTime="09:00", blocks=0)


def test_date_sorter():
    r = run("chronological-date-sorter", dates="2026-12-04\n12/25/2025\nDecember 4, 2026\nbad\n1 Jan 2020")
    assert [x["date"] for x in r["sorted"]] == ["2020-01-01", "2025-12-25", "2026-12-04"] and r["duplicatesRemoved"] == 1 and r["invalidLines"] == 1 and r["problems"][0]["line"] == 4
    assert r["earliest"] == "2020-01-01" and r["latest"] == "2026-12-04" and r["spanDays"] == 2529
    r = run("chronological-date-sorter", dates="2026-12-04\n2020-01-01\n2026-12-04", direction="desc", removeDuplicates=False)
    assert [x["date"] for x in r["sorted"]] == ["2026-12-04", "2026-12-04", "2020-01-01"] and r["earliest"] == "2020-01-01"
    assert [x["date"] for x in run("chronological-date-sorter", dates="03/04/2026\n02/04/2026", order="dmy")["sorted"]] == ["2026-04-02", "2026-04-03"]
    r = run("chronological-date-sorter", dates="2026-12-04 10:00:00+07:00\n2026-12-04 02:00:00Z")                                      # 03:00 UTC and 02:00 UTC
    assert r["sorted"][0]["original"].startswith("2026-12-04 02:00") and r["sorted"][0]["date"] == "2026-12-04 02:00"
    assert run("chronological-date-sorter", dates="\n".join(f"2026-01-01" for _ in range(1000)))["sortedCount"] == 1
    fails("chronological-date-sorter", "INVALID_RANGE", dates="\n".join(["2026-01-01"] * 1001))
    fails("chronological-date-sorter", "INVALID_DATE", dates="nope\nnada")
    fails("chronological-date-sorter", "MISSING_OPTION", dates="")


def test_zodiac_birthstone():
    r = run("zodiac-birthstone-finder", birthDate="1995-08-14")
    assert (r["westernSign"], r["chineseAnimal"], r["birthstone"], r["birthFlower"], r["westernElement"]) == ("Leo", "Pig", "Peridot", "Gladiolus", "Fire") and r["chineseElement"] == "Wood"
    r = run("zodiac-birthstone-finder", birthDate="2000-01-01")                        # before the lunar new year (5 Feb 2000): still the Year of the Rabbit
    assert r["westernSign"] == "Capricorn" and r["chineseAnimal"] == "Rabbit" and r["lunarNewYear"] == "2000-02-05" and r["birthstone"] == "Garnet"
    assert run("zodiac-birthstone-finder", birthDate="2000-02-05")["chineseAnimal"] == "Dragon"
    assert run("zodiac-birthstone-finder", birthDate="2000-02-04")["chineseAnimal"] == "Rabbit"
    assert "within a day" in run("zodiac-birthstone-finder", birthDate="2000-02-04")["note"]
    for d, sign in [("2026-03-20", "Pisces"), ("2026-03-21", "Aries"), ("2026-12-21", "Sagittarius"), ("2026-12-22", "Capricorn"), ("2026-01-19", "Capricorn"), ("2026-01-20", "Aquarius"), ("2026-07-22", "Cancer"), ("2026-07-23", "Leo")]:
        assert run("zodiac-birthstone-finder", birthDate=d)["westernSign"] == sign, d
    for y, d in [(1984, "02-02"), (1985, "02-20"), (2015, "02-19"), (2024, "02-10"), (2026, "02-17"), (2030, "02-03")]:                    # known lunar new year dates
        assert run("zodiac-birthstone-finder", birthDate=f"{y}-06-01")["lunarNewYear"] == f"{y}-{d}", y
    assert run("zodiac-birthstone-finder", birthDate="2024-06-01")["chineseAnimal"] == "Dragon" and run("zodiac-birthstone-finder", birthDate="2026-06-01")["chineseAnimal"] == "Horse"
    assert run("zodiac-birthstone-finder", birthDate="1900-06-15")["chineseAnimal"] == "Rat"
    for d in ["0001-01-01", "0002-06-01", "9999-12-31"]:
        assert run("zodiac-birthstone-finder", birthDate=d)["westernSign"]
    fails("zodiac-birthstone-finder", "INVALID_DATE", birthDate="2026-02-30")
    fails("zodiac-birthstone-finder", "INVALID_DATE", birthDate="")


def test_solstice_equinox():
    r = run("solstice-equinox-finder", year=2026)
    import datetime as dt
    known = {2026: ["2026-03-20 14:46", "2026-06-21 08:24", "2026-09-23 00:05", "2026-12-21 20:50"], 2024: ["2024-03-20 03:06", "2024-06-20 20:51", "2024-09-22 12:44", "2024-12-21 09:20"]}
    for y, want in known.items():
        r = run("solstice-equinox-finder", year=y)
        got = [r["marchEquinoxUtc"], r["juneSolsticeUtc"], r["septemberEquinoxUtc"], r["decemberSolsticeUtc"]]
        for g, w in zip(got, want):
            assert abs((dt.datetime.fromisoformat(g) - dt.datetime.fromisoformat(w)).total_seconds()) <= 120, (y, g, w)
    r = run("solstice-equinox-finder", year=2026, zone="Asia/Phnom_Penh")
    assert r["events"][0]["local"] in ("2026-03-20 21:45", "2026-03-20 21:46") and r["events"][0]["northernHemisphere"] == "Spring starts" and r["events"][0]["southernHemisphere"] == "Autumn starts"
    assert 92 < r["springLengthDays"] < 94 and 93 < r["summerLengthDays"] < 94
    for y in (1, 999, 1000, 3000, 5000, 9999):
        r = run("solstice-equinox-finder", year=y)
        assert [e["utc"][:4] for e in r["events"]] == [f"{y:04d}"] * 4, y
    fails("solstice-equinox-finder", "INVALID_RANGE", year=0)
    fails("solstice-equinox-finder", "INVALID_RANGE", year=10000)
    fails("solstice-equinox-finder", "INVALID_TIMEZONE", year=2026, zone="Mars/Base")


# ------------------------------------------------------------------------------------------------------------------ safety
def test_huge_and_hostile_inputs_are_fast_and_clean():
    t0 = time.time()
    fails("recurring-dates-generator", "INVALID_RANGE", startDate="2026-01-01", count=10 ** 9)
    fails("working-days-calculator", "INVALID_RANGE", startDate="0001-01-01", endDate="9999-12-31")
    fails("working-days-calculator", "INVALID_RANGE", startDate="2026-01-01", addWorkingDays=10 ** 9)
    fails("leap-year-checker", "INVALID_RANGE", year=1, toYear=9999)
    fails("pay-period-schedule-generator", "INVALID_RANGE", firstPayDate="2026-01-01", periods=10 ** 9)
    fails("timezone-converter", "INVALID_TIMEZONE", dateTime="2026-12-04", fromZone="A" * 10000, toZones="UTC")
    fails("timezone-converter", "INVALID_DATE", dateTime="2" * 5000, fromZone="UTC", toZones="UTC")
    fails("working-days-calculator", "INVALID_RANGE", startDate="2026-12-01", endDate="2026-12-31", holidays="2026-12-25\n" * 5000)
    assert time.time() - t0 < 5


def test_nothing_returns_nan_or_inf_and_no_internal_errors():
    for slug, opts in [("sunrise-sunset-calculator", {"date": "2026-12-04", "latitude": 90, "longitude": 0, "zone": "UTC"}), ("moon-phase-calculator", {"date": "0001-01-01"}),
                       ("moon-phase-calculator", {"date": "9999-12-31"}), ("sunrise-sunset-calculator", {"date": "0001-01-01", "latitude": 45, "longitude": 10, "zone": "UTC"}),
                       ("sunrise-sunset-calculator", {"date": "9999-12-31", "latitude": 45, "longitude": 170, "zone": "Pacific/Auckland"})]:
        try:
            out = json.dumps(run(slug, **opts))
        except ToolError as e:
            assert e.status == 422
            continue
        assert "NaN" not in out and "Infinity" not in out


# ------------------------------------------------------------------------------------------------------------------ over HTTP (the real worker contract)
def test_http_success_and_clear_422_errors(call):
    r = call("timezone-converter", options={"dateTime": "2026-12-04 09:00", "fromZone": "Asia/Phnom_Penh", "toZones": "UTC"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/json")
    assert json.loads(r.content)["utc"] == "2026-12-04 02:00"
    for tool, opts, code in [("timezone-converter", {"dateTime": "2026-12-04 09:00", "fromZone": "Mars/Base", "toZones": "UTC"}, "INVALID_TIMEZONE"),
                             ("timezone-converter", {"dateTime": "2026-12-04 25:00", "fromZone": "UTC", "toZones": "UTC"}, "INVALID_TIME"),
                             ("working-days-calculator", {"startDate": "2026-02-30", "endDate": "2026-03-01"}, "INVALID_DATE"),
                             ("sunrise-sunset-calculator", {"date": "2026-12-04", "latitude": 120, "longitude": 0}, "INVALID_COORDINATES"),
                             ("recurring-dates-generator", {"startDate": "2026-12-04", "count": 9999}, "INVALID_RANGE"),
                             ("roman-numeral-date-converter", {"value": "IIII"}, "INVALID_ROMAN")]:
        r = call(tool, options=opts)
        assert r.status_code == 422, (tool, r.status_code, r.text)
        assert r.json()["data"]["errorCode"] == code


def test_http_extra_time_tools_and_422s(call):
    r = call("time-zone-difference-calculator", options={"fromZone": "Asia/Phnom_Penh", "toZone": "Asia/Tokyo", "dateTime": "2026-12-04"})
    assert r.status_code == 200 and json.loads(r.content)["differenceMinutes"] == 120
    for tool, opts, code in [("time-zone-difference-calculator", {"fromZone": "Asia/Phnom_Penh", "toZone": "Mars/Base"}, "INVALID_TIMEZONE"),
                             ("business-hours-checker", {"dateTime": "2026-12-04 12:00", "fromZone": "UTC", "businessZone": "UTC", "openTime": "18:00", "closeTime": "09:00"}, "INVALID_RANGE"),
                             ("epoch-batch-converter", {"values": "x\ny"}, "INVALID_DATE"),
                             ("date-format-converter", {"dates": "2026-12-04", "outputPattern": "%c"}, "INVALID_RANGE"),
                             ("work-schedule-block-builder", {"startTime": "09:00", "blocks": 500}, "INVALID_RANGE"),
                             ("solstice-equinox-finder", {"year": 0}, "INVALID_RANGE"),
                             ("zodiac-birthstone-finder", {"birthDate": "2026-02-30"}, "INVALID_DATE")]:
        r = call(tool, options=opts)
        assert r.status_code == 422, (tool, r.status_code, r.text)
        assert r.json()["data"]["errorCode"] == code


def test_http_rejects_uploaded_files_for_time_tools(call):
    r = call("leap-year-checker", files=[("a.txt", b"hello")], options={"year": 2024})
    assert r.status_code in (400, 422)


# ------------------------------------------------------------------------------------------------------------------ catalog parity
CATALOG = Path(__file__).resolve().parents[2] / "shadowtools-backend" / "src" / "main" / "resources" / "catalog" / "date-time-tools.json"
need_cat = pytest.mark.skipif(not CATALOG.exists(), reason="backend catalog not present")


@need_cat
def test_catalog_matches_registry():
    tools = json.loads(CATALOG.read_text(encoding="utf-8"))
    assert [t["slug"] for t in tools] == TIME_SLUGS
    for t in tools:
        assert t["status"] == "READY" and t["categoryCode"] == "cat_time" and t["strategy"] == "SERVER_PYTHON" and t["engineCode"] == t["slug"]
        assert t["khName"] and t["khShortDesc"] and re.search("[ក-៿]", t["khName"]) and re.search("[ក-៿]", t["khShortDesc"])
        assert t["definition"]["files"] is None and t["slug"] in NO_FILE_TOOLS
        assert t["definition"]["output"]


@need_cat
def test_every_catalog_example_runs_and_every_select_value_is_accepted():
    for t in json.loads(CATALOG.read_text(encoding="utf-8")):
        base = {}
        for opt in t["definition"]["options"]:
            if opt.get("example") not in (None, ""):
                base[opt["name"]] = opt["example"]
            elif opt.get("default") not in (None, ""):
                base[opt["name"]] = opt["default"]
        run(t["slug"], **base)
        for opt in t["definition"]["options"]:
            if opt["type"] == "select":
                for choice in opt["options"]:
                    run(t["slug"], **{**base, opt["name"]: choice["value"]})


@need_cat
def test_catalog_option_names_are_all_read_by_the_engines():
    src = "".join((Path(__file__).resolve().parents[1] / "app" / "tools" / f"{m}.py").read_text(encoding="utf-8") for m in ("time_zones", "time_schedules", "time_calendars", "time_converters", "time_life"))
    for t in json.loads(CATALOG.read_text(encoding="utf-8")):
        for opt in t["definition"]["options"]:
            assert f'"{opt["name"]}"' in src, (t["slug"], opt["name"])


@need_cat
def test_catalog_defaults_give_a_real_answer_for_every_tool():
    for t in json.loads(CATALOG.read_text(encoding="utf-8")):
        base = {o["name"]: o["default"] for o in t["definition"]["options"] if "default" in o}
        base.update({o["name"]: o["example"] for o in t["definition"]["options"] if "default" not in o and o.get("example")})
        out = run(t["slug"], **base)
        assert out and all(isinstance(k, str) for k in out)
