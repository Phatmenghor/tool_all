#!/usr/bin/env python3
"""Generates shadowtools-backend/src/main/resources/catalog/date-time-tools.json (30 tools, en + kh).

Date & Time Tools: time zones and formats (converter, meeting planner, UTC / ISO 8601, daylight saving, military time), date maths and schedules (add / subtract, working days,
countdowns, recurring dates, pay periods, week numbers, fiscal quarters) and calendars, leap years and astronomy (leap years, month and year calendars, day of the week, moon phase,
sunrise and sunset, Roman numerals, time units). Everything runs on the server with the Python standard library only (datetime, zoneinfo, calendar, math, decimal, re):
no network, no AI, no files.
Usage: python3 gen_time_catalog.py <destination.json>"""
import json
import sys

BIG = 1_000_000_000_000_000


def sel(name, label, default, choices, help=None):
    o = {"name": name, "label": label, "type": "select", "default": default, "options": [{"value": v, "label": l} for v, l in choices]}
    if help:
        o["help"] = help
    return o


def num(name, label, default, lo=0, hi=BIG, required=False, help=None, placeholder=None):
    o = {"name": name, "label": label, "type": "number", "min": lo, "max": hi}
    if default is not None:
        o["default"] = default
    if required:
        o["required"] = True
    if placeholder:
        o["placeholder"] = placeholder
    if help:
        o["help"] = help
    return o


def boolean(name, label, default=False, help=None):
    o = {"name": name, "label": label, "type": "boolean", "default": default}
    if help:
        o["help"] = help
    return o


def text(name, label, required=False, default=None, placeholder=None, example=None, help=None):
    o = {"name": name, "label": label, "type": "text", "required": required}
    if default is not None:
        o["default"] = default
    if placeholder:
        o["placeholder"] = placeholder
    if example is not None:
        o["example"] = example
    if help:
        o["help"] = help
    return o


def area(name, label, placeholder, example, required=True, rows=6, help=None):
    o = {"name": name, "label": label, "type": "textarea", "required": required, "placeholder": placeholder, "example": example, "rows": rows}
    if help:
        o["help"] = help
    return o


def date_text(name, label, example, required=False, default=None, help=None):
    return text(name, label, required=required, default=default, placeholder="YYYY-MM-DD", example=example, help=help or "Write the date as year-month-day, for example 2026-12-31.")



MONTHS = [("1", "January"), ("2", "February"), ("3", "March"), ("4", "April"), ("5", "May"), ("6", "June"), ("7", "July"), ("8", "August"), ("9", "September"), ("10", "October"),
          ("11", "November"), ("12", "December")]
RULE = lambda d: sel("weekendRule", "If a date lands on a weekend", d, [("keep", "Keep it"), ("previous", "Move to the Friday before"), ("next", "Move to the Monday after")])
UNITS = [("millisecond", "Milliseconds"), ("second", "Seconds"), ("minute", "Minutes"), ("hour", "Hours"), ("day", "Days"), ("week", "Weeks"), ("fortnight", "Fortnights (2 weeks)"),
         ("month", "Months"), ("year", "Years"), ("decade", "Decades"), ("century", "Centuries")]
ZONE_HELP = "Use a place name such as Asia/Phnom_Penh, America/New_York or Europe/London, or an offset such as UTC+7. Friendly names like Phnom Penh, London or Tokyo also work."
LIM = {
    "zones": "Time zones must be real IANA names (for example Asia/Phnom_Penh), a friendly name such as London, or a fixed offset such as UTC+7. Up to 24 zones at a time. A clock time that does not exist because the clocks jump forward is refused. Daylight-saving rules come from the server's time zone data and are reliable for years 1900 to 2100.",
    "schedules": "Dates must be real calendar dates written as YYYY-MM-DD (years 1 to 9999), times use a 24-hour clock. At most 500 dates are generated, 200 holidays are read and working-day ranges are limited to 100 years. Results are for planning, not legal deadlines.",
    "calendars": "Calendars use the Gregorian system (years 1 to 9999). Moon phase, sunrise and sunset are astronomical estimates: moon phases are usually within a day and sun times within a couple of minutes, and they ignore hills, buildings and weather. Roman numerals cover 1 to 3999.",
}
T = []


def add(slug, group, en, kh, den, dkh, options, limits=None):
    T.append({"slug": slug, "group": group, "en": en, "kh": kh, "den": den, "dkh": dkh, "options": options, "limits": limits})


def zone(name, label, example, required=True, default=None, help=None):
    return text(name, label, required=required, default=default, placeholder="Asia/Phnom_Penh", example=example, help=help or ZONE_HELP)


def hmm(name, label, default, help="24-hour clock, for example 09:00."):
    return text(name, label, default=default, placeholder="HH:MM", help=help)


def dtext(name, label, example, required=False, help="Write year-month-day, and add the time if you need it: 2026-12-31 09:30."):
    return text(name, label, required=required, placeholder="YYYY-MM-DD HH:MM", example=example, help=help)


# ===================================================================================================== 1. time zones and formats (5)
add("timezone-converter", "zones", "Timezone Converter", "ឧបករណ៍បំប្លែងល្វែងម៉ោង",
    "Turn a date and time in one place into the local time in many other places at once, with the UTC offset, the zone abbreviation and whether it lands on another day.",
    "បំប្លែងកាលបរិច្ឆេទ និងម៉ោងនៅកន្លែងមួយ ទៅជាម៉ោងក្នុងតំបន់ជាច្រើនក្នុងពេលតែមួយ ព្រមទាំងបង្ហាញ UTC offset អក្សរកាត់ល្វែងម៉ោង និងថាតើធ្លាក់លើថ្ងៃផ្សេងឬអត់។",
    [dtext("dateTime", "Date and time", "2026-12-04 09:00", True), zone("fromZone", "From time zone", "Asia/Phnom_Penh"),
     area("toZones", "Convert to (one time zone per line)", "America/New_York\nEurope/London", "America/New_York\nEurope/London\nAsia/Tokyo", rows=5, help="Up to 24 time zones."),
     sel("ambiguous", "If the clock time happens twice", "earlier", [("earlier", "Use the first time"), ("later", "Use the second time")], help="Only matters in the hour when the clocks go back.")],
    LIM["zones"])
add("world-clock-meeting-planner", "zones", "World Clock Meeting Planner", "ឧបករណ៍រៀបចំការប្រជុំតាមនាឡិកាពិភពលោក",
    "Find meeting start times that fit inside everyone's working hours across several time zones, and see the local time for each person.",
    "រកម៉ោងចាប់ផ្តើមប្រជុំដែលស្ថិតក្នុងម៉ោងធ្វើការរបស់មនុស្សគ្រប់គ្នាតាមល្វែងម៉ោងផ្សេងៗ ហើយមើលម៉ោងក្នុងតំបន់របស់អ្នកម្នាក់ៗ។",
    [area("zones", "Time zones (one per line, at least 2)", "Asia/Phnom_Penh\nEurope/London", "Asia/Phnom_Penh\nAsia/Singapore\nAsia/Tokyo", rows=5, help="The first one is the zone the start times are listed in."),
     date_text("date", "Meeting date", "2026-12-04", True), hmm("workStart", "Work day starts", "09:00"), hmm("workEnd", "Work day ends", "17:00"),
     num("durationMinutes", "Meeting length (minutes)", 60, 15, 480)],
    LIM["zones"])
add("utc-iso8601-converter", "zones", "UTC & ISO 8601 Converter", "ឧបករណ៍បំប្លែង UTC និង ISO 8601",
    "Convert between ISO 8601 date-times, UTC and Unix timestamps, and see the same moment in any time zone.",
    "បំប្លែងរវាងទម្រង់ ISO 8601 UTC និង Unix timestamp ព្រមទាំងមើលពេលវេលាដូចគ្នានៅក្នុងល្វែងម៉ោងណាមួយ។",
    [text("value", "ISO 8601 date-time or Unix timestamp", required=True, placeholder="2026-12-04T09:30:00+07:00", example="2026-12-04T09:30:00+07:00",
          help="Examples: 2026-12-04T02:30:00Z, 2026-12-04 09:30+07:00 or 1796351400 (seconds or milliseconds)."),
     zone("zone", "Show it in this time zone", "UTC", False, "UTC", "Also used to read a date-time that has no offset.")],
    LIM["zones"])
add("dst-transition-checker", "zones", "DST Transition Checker", "ឧបករណ៍ពិនិត្យការប្តូរម៉ោងរដូវ (DST)",
    "See when a place changes its clocks in a given year, how big the jump is, and whether daylight saving time is on for a date you choose.",
    "មើលថាតើតំបន់មួយប្តូរម៉ោងនៅពេលណាក្នុងឆ្នាំណាមួយ ប្តូរប៉ុន្មាននាទី និងថាតើម៉ោងរដូវក្តៅកំពុងប្រើនៅកាលបរិច្ឆេទដែលអ្នកជ្រើសរើសឬអត់។",
    [zone("zone", "Time zone", "America/New_York"), num("year", "Year", 2026, 1900, 2100, True), dtext("checkDate", "Check one date (optional)", "2026-07-01")],
    LIM["zones"])
add("military-time-converter", "zones", "Military Time Converter", "ឧបករណ៍បំប្លែងម៉ោងយោធា",
    "Switch between 12-hour clock time and 24-hour military time, and see how it is said aloud.",
    "ប្តូររវាងម៉ោង ១២ ម៉ោង និងម៉ោងយោធា ២៤ ម៉ោង ហើយមើលរបៀបនិយាយម៉ោងនោះឱ្យឮ។",
    [text("time", "Time", required=True, placeholder="6:30 PM or 1830", example="6:30 PM", help="Try 6:30 PM, 18:30, 1830 or 0000.")],
    "Enter one time at a time. Both 12-hour times (with AM or PM) and 24-hour times are understood. 24:00 is read as 00:00.")

# ===================================================================================================== 2. date maths, working days and schedules (7)
add("add-subtract-time-calculator", "schedules", "Add / Subtract Time Calculator", "ឧបករណ៍បូក ដកពេលវេលា",
    "Add or subtract years, months, weeks, days, hours, minutes and seconds from a date and time, with daylight saving handled for the time zone you pick.",
    "បូក ឬដក ឆ្នាំ ខែ សប្តាហ៍ ថ្ងៃ ម៉ោង នាទី និងវិនាទី ពីកាលបរិច្ឆេទ និងម៉ោងមួយ ដោយគិតពីការប្តូរម៉ោងរដូវសម្រាប់ល្វែងម៉ោងដែលអ្នកជ្រើសរើស។",
    [dtext("start", "Start date and time", "2026-12-04 09:00", True), sel("operation", "Operation", "add", [("add", "Add"), ("subtract", "Subtract")]),
     num("years", "Years", 0, 0, 1000000), num("months", "Months", 0, 0, 1000000), num("weeks", "Weeks", 0, 0, 1000000), num("days", "Days", 30, 0, 1000000), num("hours", "Hours", 0, 0, 1000000),
     num("minutes", "Minutes", 0, 0, 1000000), num("seconds", "Seconds", 0, 0, 1000000), zone("zone", "Time zone", "UTC", False, "UTC")],
    LIM["schedules"])
add("working-days-calculator", "schedules", "Working Days Calculator", "ឧបករណ៍គណនាថ្ងៃធ្វើការ",
    "Count the working days between two dates, or find the date after a number of working days, skipping weekends and the holidays you list.",
    "រាប់ថ្ងៃធ្វើការរវាងកាលបរិច្ឆេទពីរ ឬរកកាលបរិច្ឆេទបន្ទាប់ពីចំនួនថ្ងៃធ្វើការមួយ ដោយរំលងចុងសប្តាហ៍ និងថ្ងៃឈប់សម្រាកដែលអ្នកបញ្ចូល។",
    [date_text("startDate", "Start date", "2026-12-01", True), date_text("endDate", "End date", "2026-12-31", False, help="Leave empty if you add working days below."),
     num("addWorkingDays", "Or: add this many working days to the start date", 0, -50000, 50000, help="Use a negative number to go back. When it is not 0, the end date is ignored."),
     sel("weekend", "Weekend days", "sat-sun", [("sat-sun", "Saturday and Sunday"), ("fri-sat", "Friday and Saturday"), ("sun-only", "Sunday only"), ("none", "No weekend")]),
     boolean("includeEnd", "Count the end date too", True),
     area("holidays", "Holidays (one date per line)", "2026-12-25 Christmas", "2026-12-25 Christmas", required=False, rows=5, help="Write YYYY-MM-DD at the start of each line. A note after the date is fine. Up to 200 holidays.")],
    LIM["schedules"])
add("countdown-target-calculator", "schedules", "Countdown to a Date Calculator", "ឧបករណ៍រាប់ថយក្រោយទៅកាលបរិច្ឆេទគោលដៅ",
    "See how many days, hours and minutes are left until a target date and time, or how long ago it was.",
    "មើលថាសល់ប៉ុន្មានថ្ងៃ ម៉ោង និងនាទី រហូតដល់កាលបរិច្ឆេទ និងម៉ោងគោលដៅ ឬថាកន្លងផុតមកប៉ុន្មានហើយ។",
    [dtext("target", "Target date and time", "2027-01-01 00:00", True), zone("zone", "Time zone", "Asia/Phnom_Penh", False, "Asia/Phnom_Penh"),
     dtext("now", "Count from (optional)", "2026-12-04 20:00", help="Leave empty to count from the current time.")],
    LIM["schedules"])
add("recurring-dates-generator", "schedules", "Recurring Dates Generator", "ឧបករណ៍បង្កើតកាលបរិច្ឆេទដែលកើតឡើងម្តងទៀត",
    "List repeating dates (daily, weekly, every two weeks, monthly, quarterly or yearly) from a start date, with the option to move weekend dates to a weekday.",
    "បង្កើតបញ្ជីកាលបរិច្ឆេទដែលកើតឡើងម្តងទៀត (រាល់ថ្ងៃ សប្តាហ៍ ២ សប្តាហ៍ ខែ ត្រីមាស ឬឆ្នាំ) ពីថ្ងៃចាប់ផ្តើម ហើយអាចប្តូរថ្ងៃចុងសប្តាហ៍ទៅថ្ងៃធ្វើការ។",
    [date_text("startDate", "Start date", "2026-01-31", True), sel("frequency", "Repeats", "monthly", [("daily", "Every day"), ("weekly", "Every week"), ("biweekly", "Every 2 weeks"), ("monthly", "Every month"), ("quarterly", "Every 3 months"), ("yearly", "Every year")]),
     num("count", "How many dates", 12, 1, 500), date_text("endDate", "Stop after (optional)", "2027-12-31"), RULE("keep")],
    LIM["schedules"])
add("pay-period-schedule-generator", "schedules", "Pay Period Schedule Generator", "ឧបករណ៍បង្កើតតារាងរយៈពេលបើកប្រាក់ខែ",
    "Build a payroll calendar: weekly, every two weeks, twice a month or monthly, with period start and end dates and pay dates moved off weekends.",
    "បង្កើតប្រតិទិនបើកប្រាក់ខែ៖ ប្រចាំសប្តាហ៍ រៀងរាល់ ២ សប្តាហ៍ ពីរដងក្នុងមួយខែ ឬប្រចាំខែ ជាមួយថ្ងៃចាប់ផ្តើម និងបញ្ចប់នៃរយៈពេល និងថ្ងៃបើកប្រាក់ដែលប្តូរចេញពីចុងសប្តាហ៍។",
    [date_text("firstPayDate", "First pay date", "2026-12-04", True), sel("frequency", "Paid", "biweekly", [("weekly", "Every week"), ("biweekly", "Every 2 weeks"), ("semi-monthly", "Twice a month (15th and last day)"), ("monthly", "Once a month")]),
     num("periods", "How many pay dates", 26, 1, 500), RULE("previous"), num("payLagDays", "Days between period end and pay day", 0, 0, 60, help="Use 0 if people are paid on the last day of the period.")],
    LIM["schedules"] + " Semi-monthly pay uses the 15th and the last day of each month.")
add("week-number-calculator", "schedules", "Week Number Calculator", "ឧបករណ៍គណនាលេខសប្តាហ៍",
    "Find the ISO week number of any date, or the dates of a given week, together with the day of the year and days left in the year.",
    "រកលេខសប្តាហ៍ ISO នៃកាលបរិច្ឆេទណាមួយ ឬកាលបរិច្ឆេទនៃសប្តាហ៍ណាមួយ ព្រមទាំងថ្ងៃទីប៉ុន្មានក្នុងឆ្នាំ និងថ្ងៃដែលនៅសល់។",
    [date_text("date", "Date", "2026-12-04", False, help="Leave empty to look up a week by number instead."),
     num("year", "Year (when looking up a week)", None, 1, 9999), num("weekNumber", "Week number (when looking up a week)", None, 1, 53)],
    "ISO weeks start on Monday and week 1 is the week with the first Thursday of the year. The US week number (weeks start on Sunday, week 1 contains 1 January) is shown too.")
add("quarter-fiscal-year-calculator", "schedules", "Quarter & Fiscal Year Calculator", "ឧបករណ៍គណនាត្រីមាស និងឆ្នាំសារពើពន្ធ",
    "Find the calendar quarter and fiscal year of a date, with the start and end of each fiscal quarter for the year your business starts in any month.",
    "រកត្រីមាសតាមប្រតិទិន និងឆ្នាំសារពើពន្ធនៃកាលបរិច្ឆេទមួយ ព្រមទាំងថ្ងៃចាប់ផ្តើម និងបញ្ចប់នៃត្រីមាសនីមួយៗ សម្រាប់អាជីវកម្មដែលចាប់ផ្តើមឆ្នាំនៅខែណាក៏បាន។",
    [date_text("date", "Date", "2026-12-04", True), sel("fiscalStartMonth", "Fiscal year starts in", "7", MONTHS), sel("naming", "Name the fiscal year by its", "end", [("end", "Ending year (FY2027 = Jul 2026 to Jun 2027)"), ("start", "Starting year")])],
    LIM["schedules"])

# ===================================================================================================== 3. calendars, leap years and astronomy (8)
add("leap-year-checker", "calendars", "Leap Year Checker", "ឧបករណ៍ពិនិត្យឆ្នាំអធិកសុរទិន",
    "Check if a year is a leap year and why, see the nearest leap years, or list every leap year in a range.",
    "ពិនិត្យថាតើឆ្នាំមួយជាឆ្នាំអធិកសុរទិនឬអត់ និងមូលហេតុ មើលឆ្នាំអធិកសុរទិនជិតបំផុត ឬរាយឆ្នាំអធិកសុរទិនទាំងអស់ក្នុងចន្លោះមួយ។",
    [num("year", "Year", 2028, 1, 9999, True), num("toYear", "List leap years up to (optional)", None, 1, 9999, help="Fill this in to list every leap year from the year above to this one. Up to 2,000 years.")],
    LIM["calendars"])
add("monthly-calendar-generator", "calendars", "Monthly Calendar Generator", "ឧបករណ៍បង្កើតប្រតិទិនប្រចាំខែ",
    "Show any month as a clean calendar grid with ISO week numbers, starting the week on Monday or Sunday.",
    "បង្ហាញខែណាមួយជាតារាងប្រតិទិនស្អាត ជាមួយលេខសប្តាហ៍ ISO ដោយចាប់ផ្តើមសប្តាហ៍នៅថ្ងៃច័ន្ទ ឬថ្ងៃអាទិត្យ។",
    [num("year", "Year", 2026, 1, 9999, True), sel("month", "Month", "12", MONTHS), sel("weekStart", "Week starts on", "monday", [("monday", "Monday"), ("sunday", "Sunday")])],
    LIM["calendars"])
add("yearly-calendar-generator", "calendars", "Yearly Calendar Generator", "ឧបករណ៍បង្កើតប្រតិទិនប្រចាំឆ្នាំ",
    "See a whole year at a glance: days, weekdays, weekends, first and last day and ISO weeks for every month.",
    "មើលឆ្នាំទាំងមូលក្នុងមួយភ្លែត៖ ចំនួនថ្ងៃ ថ្ងៃធ្វើការ ចុងសប្តាហ៍ ថ្ងៃដំបូង និងចុងក្រោយ និងសប្តាហ៍ ISO នៃគ្រប់ខែ។",
    [num("year", "Year", 2026, 1, 9999, True)], LIM["calendars"])
add("day-of-week-finder", "calendars", "Day of the Week Finder", "ឧបករណ៍រកថ្ងៃក្នុងសប្តាហ៍",
    "Find what day of the week any date falls on, or find dates like the 4th Thursday of November or the last Friday of a month.",
    "រកថាកាលបរិច្ឆេទណាមួយធ្លាក់លើថ្ងៃអ្វីក្នុងសប្តាហ៍ ឬរកកាលបរិច្ឆេទដូចជា ថ្ងៃព្រហស្បតិ៍ទី ៤ នៃខែវិច្ឆិកា ឬថ្ងៃសុក្រចុងក្រោយនៃខែ។",
    [date_text("date", "Date", "2026-12-04", False, help="Leave empty to find the Nth weekday of a month instead."),
     num("year", "Year (Nth weekday)", None, 1, 9999), sel("month", "Month (Nth weekday)", "11", MONTHS),
     sel("weekday", "Weekday (Nth weekday)", "thursday", [("monday", "Monday"), ("tuesday", "Tuesday"), ("wednesday", "Wednesday"), ("thursday", "Thursday"), ("friday", "Friday"), ("saturday", "Saturday"), ("sunday", "Sunday")]),
     sel("nth", "Which one (Nth weekday)", "4", [("1", "1st"), ("2", "2nd"), ("3", "3rd"), ("4", "4th"), ("5", "5th"), ("last", "Last")])],
    LIM["calendars"])
add("moon-phase-calculator", "calendars", "Moon Phase Calculator", "ឧបករណ៍គណនាដំណាក់កាលព្រះច័ន្ទ",
    "See the moon's phase, how much of it is lit and its age for any date, plus the next full moon and new moon.",
    "មើលដំណាក់កាលព្រះច័ន្ទ ចំណែកដែលភ្លឺ និងអាយុរបស់វា នៅកាលបរិច្ឆេទណាមួយ ព្រមទាំងពេញបូណ៌មី និងថ្ងៃព្រះច័ន្ទងងឹតបន្ទាប់។",
    [dtext("date", "Date (UTC)", "2026-12-04", False, "Leave empty to use the current time.")],
    LIM["calendars"])
add("sunrise-sunset-calculator", "calendars", "Sunrise & Sunset Calculator", "ឧបករណ៍គណនាម៉ោងថ្ងៃរះ និងថ្ងៃលិច",
    "Work out sunrise, sunset, solar noon and day length for any place and date from its latitude and longitude.",
    "គណនាម៉ោងថ្ងៃរះ ថ្ងៃលិច ថ្ងៃត្រង់ និងរយៈពេលពេលថ្ងៃ សម្រាប់ទីកន្លែង និងកាលបរិច្ឆេទណាមួយ ដោយប្រើ latitude និង longitude។",
    [date_text("date", "Date", "2026-12-04", True), num("latitude", "Latitude", 11.5564, -90, 90, True, help="North is positive, south is negative. Phnom Penh is about 11.56."),
     num("longitude", "Longitude", 104.9282, -180, 180, True, help="East is positive, west is negative. Phnom Penh is about 104.93."), zone("zone", "Show times in", "Asia/Phnom_Penh", False, "Asia/Phnom_Penh")],
    LIM["calendars"])
add("roman-numeral-date-converter", "calendars", "Roman Numeral Date Converter", "ឧបករណ៍បំប្លែងកាលបរិច្ឆេទជាលេខរ៉ូម៉ាំង",
    "Turn a date or a year into Roman numerals, or read Roman numerals back as a number or date.",
    "បំប្លែងកាលបរិច្ឆេទ ឬឆ្នាំទៅជាលេខរ៉ូម៉ាំង ឬអានលេខរ៉ូម៉ាំងត្រឡប់មកជាលេខ ឬកាលបរិច្ឆេទវិញ។",
    [text("value", "Date, number or Roman numeral", required=True, placeholder="2026-12-04, 1994 or MMXXVI", example="2026-12-04", help="A date (2026-12-04), a number from 1 to 3999 or a Roman numeral such as MCMXCIV.")],
    "Roman numerals cover 1 to 3999. Only the standard form is accepted, so IIII is refused and IV is the right way to write 4.")
add("time-unit-converter", "calendars", "Time Unit Converter", "ឧបករណ៍បំប្លែងឯកតាពេលវេលា",
    "Convert between milliseconds, seconds, minutes, hours, days, weeks, months, years, decades and centuries, with a table of every unit.",
    "បំប្លែងរវាងមីលីវិនាទី វិនាទី នាទី ម៉ោង ថ្ងៃ សប្តាហ៍ ខែ ឆ្នាំ ទសវត្សរ៍ និងសតវត្ស ព្រមទាំងតារាងឯកតាទាំងអស់។",
    [num("value", "Amount", 90, 0, 1000000000000000, True), sel("from", "From", "minute", UNITS), sel("to", "To", "hour", UNITS)],
    "Amounts from 0 up to 1,000,000,000,000,000. A month is 30.44 days and a year is 365.2425 days (the Gregorian average).")

# ===================================================================================================== 4. more time zone, format and everyday time tools (10)
add("time-zone-difference-calculator", "zones", "Time Zone Difference Calculator", "ឧបករណ៍គណនាភាពខុសគ្នានៃល្វែងម៉ោង",
    "Find the exact hour and minute difference between two time zones on any date, with each zone's UTC offset and the matching clock time.",
    "រកភាពខុសគ្នាច្បាស់លាស់ជាម៉ោង និងនាទីរវាងល្វែងម៉ោងពីរនៅកាលបរិច្ឆេទណាមួយ ជាមួយ UTC offset នៃល្វែងម៉ោងនីមួយៗ និងម៉ោងដែលត្រូវគ្នា។",
    [zone("fromZone", "First time zone", "Asia/Phnom_Penh"), zone("toZone", "Second time zone", "America/New_York"),
     dtext("dateTime", "Date and time (optional)", "2026-12-04 09:00", help="The difference can change with daylight saving, so pick the date you care about. Leave empty for now.")],
    LIM["zones"])
add("business-hours-checker", "zones", "Business Hours Checker", "ឧបករណ៍ពិនិត្យម៉ោងធ្វើការ",
    "Check if a moment in your time zone falls inside a business's opening hours in another time zone, and when it next opens or closes.",
    "ពិនិត្យថាតើពេលវេលាមួយក្នុងល្វែងម៉ោងរបស់អ្នក ធ្លាក់ក្នុងម៉ោងបើករបស់អាជីវកម្មក្នុងល្វែងម៉ោងផ្សេងឬអត់ និងពេលណាវាបើក ឬបិទបន្ទាប់។",
    [dtext("dateTime", "Your date and time", "2026-12-04 23:30", True), zone("fromZone", "Your time zone", "Asia/Phnom_Penh"), zone("businessZone", "Business time zone", "America/New_York"),
     hmm("openTime", "Opens at", "09:00"), hmm("closeTime", "Closes at", "17:00"),
     sel("openDays", "Open on", "mon-fri", [("mon-fri", "Monday to Friday"), ("mon-sat", "Monday to Saturday"), ("sun-thu", "Sunday to Thursday"), ("every-day", "Every day")])],
    LIM["zones"])
add("epoch-batch-converter", "zones", "Epoch Batch Converter", "ឧបករណ៍បំប្លែង Epoch ជាបាច់",
    "Convert a whole list of Unix timestamps (seconds, milliseconds or microseconds) to ISO 8601 and readable dates, or the other way round, one per line.",
    "បំប្លែងបញ្ជី Unix timestamp ទាំងមូល (វិនាទី មីលីវិនាទី ឬមីក្រូវិនាទី) ទៅជា ISO 8601 និងកាលបរិច្ឆេទដែលអាចអានបាន ឬបញ្ច្រាស់វិញ ម្តងមួយបន្ទាត់។",
    [area("values", "Timestamps or dates (one per line)", "1700000000\n2026-12-04T09:30:00+07:00", "1700000000\n1700000000000\n2026-12-04T09:30:00+07:00", rows=6, help="Up to 1,000 lines. Bad lines are marked and the rest are still converted."),
     sel("unit", "Unit of the numbers", "auto", [("auto", "Detect it"), ("s", "Seconds"), ("ms", "Milliseconds"), ("us", "Microseconds")]),
     zone("zone", "Show local time in", "Asia/Phnom_Penh", False, "UTC")],
    LIM["zones"] + " Up to 1,000 lines at a time.")
add("date-format-converter", "zones", "Date Format Converter", "ឧបករណ៍បំប្លែងទម្រង់កាលបរិច្ឆេទ",
    "Turn dates into ISO 8601, MM/DD/YYYY, DD/MM/YYYY, RFC 2822, SQL and long formats, or into your own pattern such as %d %B %Y.",
    "បំប្លែងកាលបរិច្ឆេទទៅជាទម្រង់ ISO 8601 MM/DD/YYYY DD/MM/YYYY RFC 2822 SQL និងទម្រង់វែង ឬទម្រង់ផ្ទាល់ខ្លួនរបស់អ្នកដូចជា %d %B %Y។",
    [area("dates", "Dates (one per line)", "12/25/2026\n25.12.2026 14:30\nDecember 4, 2026", "12/25/2026\n25.12.2026 14:30\nDecember 4, 2026", rows=5, help="Up to 1,000 lines. ISO, 12/25/2026, 25.12.2026, RFC 2822 and 'December 4, 2026' are understood."),
     sel("order", "For dates like 03/04/2026 read it as", "mdy", [("mdy", "Month first (MM/DD/YYYY)"), ("dmy", "Day first (DD/MM/YYYY)")], help="Only used when the date could be read either way. 25/12/2026 is always day first."),
     text("inputPattern", "Input pattern (optional)", placeholder="%d-%b-%y", help="Use this when your dates have an unusual shape. Codes: %Y %y %m %d %H %M %S %B %b %A %a %I %p %j."),
     text("outputPattern", "Your own output pattern (optional)", placeholder="%A, %d %B %Y", help="Codes: %Y %y %m %d %H %M %S %B %b %A %a %I %p %j. Up to 40 characters.")],
    LIM["schedules"] + " Only the listed pattern codes are allowed. Up to 1,000 lines at a time.")

add("period-progress-calculator", "schedules", "Period Progress Calculator", "ឧបករណ៍គណនាវឌ្ឍនភាពនៃរយៈពេល",
    "See exactly how much of the current week, month, quarter and year has passed on any date, with the days that remain.",
    "មើលថាសប្តាហ៍ ខែ ត្រីមាស និងឆ្នាំបច្ចុប្បន្នកន្លងផុតប៉ុន្មានភាគរយនៅកាលបរិច្ឆេទណាមួយ ជាមួយចំនួនថ្ងៃដែលនៅសល់។",
    [dtext("date", "Date (optional)", "2026-12-04 15:00", help="Leave empty to use the current date and time (UTC)."), sel("weekStart", "Week starts on", "monday", [("monday", "Monday"), ("sunday", "Sunday")])],
    LIM["schedules"])
add("sleep-cycle-bedtime-calculator", "schedules", "Sleep Cycle Bedtime Calculator", "ឧបករណ៍គណនាម៉ោងចូលគេងតាមវដ្តនៃការដេក",
    "Find bedtimes that wake you at the end of a 90-minute sleep cycle, or the best wake-up times from the time you go to bed.",
    "រកម៉ោងចូលគេងដែលដាស់អ្នកនៅចុងវដ្តដេក ៩០ នាទី ឬម៉ោងភ្ញាក់ដែលល្អបំផុតពីម៉ោងដែលអ្នកចូលគេង។",
    [sel("mode", "I want to know", "bedtime", [("bedtime", "When to go to bed"), ("wakeup", "When to wake up")]), text("time", "Wake-up time or bedtime", required=True, placeholder="07:00", example="07:00", help="24-hour clock. If you pick 'When to go to bed' this is the time you want to wake up."),
     num("fallAsleepMinutes", "Minutes it takes you to fall asleep", 15, 0, 120), num("cycleMinutes", "Length of one sleep cycle (minutes)", 90, 60, 120)],
    "Sleep cycles are a general guide for adults, not medical advice. Sleep needs differ from person to person, so talk to a doctor about long-term sleep problems.")
add("work-schedule-block-builder", "schedules", "Work Schedule Block Builder", "ឧបករណ៍បង្កើតប្លុកកាលវិភាគការងារ",
    "Build a timed plan of work sessions and breaks from a start time, session length, break length and number of blocks, with an optional long break.",
    "បង្កើតផែនការពេលវេលានៃវគ្គធ្វើការ និងការសម្រាក ពីម៉ោងចាប់ផ្តើម រយៈពេលវគ្គ រយៈពេលសម្រាក និងចំនួនប្លុក ជាមួយការសម្រាកវែងជាជម្រើស។",
    [text("startTime", "Start time", required=True, placeholder="09:00", example="09:00", help="24-hour clock."), num("sessionMinutes", "Work session (minutes)", 50, 5, 480), num("breakMinutes", "Break (minutes)", 10, 0, 240),
     num("blocks", "Number of work blocks", 4, 1, 100), num("longBreakEvery", "Long break after every N blocks (0 = never)", 0, 0, 100), num("longBreakMinutes", "Long break (minutes)", 30, 0, 480)],
    "Up to 100 work blocks. A plan that runs past midnight is marked (+1d). Times are clock times without a date or time zone.")
add("chronological-date-sorter", "schedules", "Chronological Date Sorter", "ឧបករណ៍តម្រៀបកាលបរិច្ឆេទតាមលំដាប់ពេលវេលា",
    "Clean up a messy list of dates in mixed formats: read them, remove duplicates and sort them from oldest to newest or newest to oldest.",
    "សម្អាតបញ្ជីកាលបរិច្ឆេទដែលច្របូកច្របល់ក្នុងទម្រង់ផ្សេងៗ៖ អាន លុបការស្ទួន និងតម្រៀបពីចាស់ទៅថ្មី ឬថ្មីទៅចាស់។",
    [area("dates", "Dates (one per line)", "2026-12-04\n12/25/2025\nDecember 4, 2026\n1 Jan 2020", "2026-12-04\n12/25/2025\nDecember 4, 2026\n1 Jan 2020", rows=6, help="Up to 1,000 lines. Lines that are not dates are listed instead of stopping the sort."),
     sel("direction", "Sort", "asc", [("asc", "Oldest first"), ("desc", "Newest first")]), sel("order", "For dates like 03/04/2026 read it as", "mdy", [("mdy", "Month first (MM/DD/YYYY)"), ("dmy", "Day first (DD/MM/YYYY)")]),
     boolean("removeDuplicates", "Remove duplicate dates", True)],
    LIM["schedules"] + " Up to 1,000 lines at a time.")

add("zodiac-birthstone-finder", "calendars", "Zodiac & Birthstone Finder", "ឧបករណ៍រកសញ្ញារាសី ត្បូងកំណើត និងផ្កាកំណើត",
    "Find the Western zodiac sign, Chinese zodiac animal, birthstone and birth flower for any birth date.",
    "រកសញ្ញារាសីលោកខាងលិច សត្វឆ្នាំចិន ត្បូងកំណើត និងផ្កាកំណើត សម្រាប់ថ្ងៃកំណើតណាមួយ។",
    [date_text("birthDate", "Birth date", "1995-08-14", True)],
    "For fun and general interest. Chinese zodiac years change at the lunar new year, which is worked out from the moon's cycle and can be a day off in rare years. Birthstones and flowers follow the modern list.")
add("solstice-equinox-finder", "calendars", "Solstice & Equinox Finder", "ឧបករណ៍រកថ្ងៃអយនាន្ត និងវិសុវកាល",
    "Find the dates and times of the March and September equinoxes and the June and December solstices for any year, in UTC and your time zone.",
    "រកកាលបរិច្ឆេទ និងម៉ោងនៃវិសុវកាលខែមីនា និងកញ្ញា និងអយនាន្តខែមិថុនា និងធ្នូ សម្រាប់ឆ្នាំណាមួយ ជាម៉ោង UTC និងល្វែងម៉ោងរបស់អ្នក។",
    [num("year", "Year", 2026, 1, 9999, True), zone("zone", "Show local time in", "Asia/Phnom_Penh", False, "UTC")],
    LIM["calendars"] + " Season times are accurate to about a minute for years 1000 to 3000.")

assert len(T) == 30 and len({t["slug"] for t in T}) == 30, len(T)
out = []
for i, t in enumerate(T, 1):
    out.append({
        "code": f"time_{i:03d}", "slug": t["slug"], "categoryCode": "cat_time", "name": t["en"], "khName": t["kh"], "shortDescription": t["den"], "khShortDesc": t["dkh"],
        "limitations": t["limits"] or LIM[t["group"]], "group": t["group"], "strategy": "SERVER_PYTHON", "engineCode": t["slug"], "status": "READY", "sortOrder": i,
        "definition": {"files": None, "options": t["options"], "output": "json"},
    })
dest = sys.argv[1]
with open(dest, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("wrote", len(out), dest)
