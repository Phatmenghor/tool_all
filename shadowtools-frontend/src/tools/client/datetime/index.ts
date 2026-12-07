/* Date & Time Tools (30): slug -> browser engine. Ported from time_zones / time_schedules / time_calendars / time_converters / time_life. */
import { noFiles, type Options, type ReportData, type ReportEngine } from "../shared/report";
import { dayOfWeekFinder, leapYearChecker, monthlyCalendarGenerator, moonPhaseCalculator, romanNumeralDateConverter, sunriseSunsetCalculator, timeUnitConverter, yearlyCalendarGenerator } from "./calendars";
import { chronologicalDateSorter, dateFormatConverter } from "./formats";
import { periodProgressCalculator, sleepCycleBedtimeCalculator, solsticeEquinoxFinder, workScheduleBlockBuilder, zodiacBirthstoneFinder } from "./life";
import {
  addSubtractTimeCalculator, countdownTargetCalculator, payPeriodScheduleGenerator, quarterFiscalYearCalculator, recurringDatesGenerator, weekNumberCalculator, workingDaysCalculator,
} from "./schedules";
import {
  businessHoursChecker, dstTransitionChecker, epochBatchConverter, militaryTimeConverter, timeZoneDifferenceCalculator, timezoneConverter, utcIso8601Converter, worldClockMeetingPlanner,
} from "./zones";

const tool = (fn: (o: Options) => ReportData): ReportEngine => ({ options, files }) => {
  noFiles(files);
  return fn(options);
};

export const DATETIME_ENGINES: Record<string, ReportEngine> = {
  "timezone-converter": tool(timezoneConverter),
  "world-clock-meeting-planner": tool(worldClockMeetingPlanner),
  "utc-iso8601-converter": tool(utcIso8601Converter),
  "dst-transition-checker": tool(dstTransitionChecker),
  "military-time-converter": tool(militaryTimeConverter),
  "add-subtract-time-calculator": tool(addSubtractTimeCalculator),
  "working-days-calculator": tool(workingDaysCalculator),
  "countdown-target-calculator": tool(countdownTargetCalculator),
  "recurring-dates-generator": tool(recurringDatesGenerator),
  "pay-period-schedule-generator": tool(payPeriodScheduleGenerator),
  "week-number-calculator": tool(weekNumberCalculator),
  "quarter-fiscal-year-calculator": tool(quarterFiscalYearCalculator),
  "leap-year-checker": tool(leapYearChecker),
  "monthly-calendar-generator": tool(monthlyCalendarGenerator),
  "yearly-calendar-generator": tool(yearlyCalendarGenerator),
  "day-of-week-finder": tool(dayOfWeekFinder),
  "moon-phase-calculator": tool(moonPhaseCalculator),
  "sunrise-sunset-calculator": tool(sunriseSunsetCalculator),
  "roman-numeral-date-converter": tool(romanNumeralDateConverter),
  "time-unit-converter": tool(timeUnitConverter),
  "time-zone-difference-calculator": tool(timeZoneDifferenceCalculator),
  "business-hours-checker": tool(businessHoursChecker),
  "epoch-batch-converter": tool(epochBatchConverter),
  "date-format-converter": tool(dateFormatConverter),
  "chronological-date-sorter": tool(chronologicalDateSorter),
  "period-progress-calculator": tool(periodProgressCalculator),
  "sleep-cycle-bedtime-calculator": tool(sleepCycleBedtimeCalculator),
  "work-schedule-block-builder": tool(workScheduleBlockBuilder),
  "zodiac-birthstone-finder": tool(zodiacBirthstoneFinder),
  "solstice-equinox-finder": tool(solsticeEquinoxFinder),
};
