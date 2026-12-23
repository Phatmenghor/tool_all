/* The 30 Date & Time Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/date-time-tools.json); this file only classifies slugs. */

export type TimeGroup = "zones" | "schedules" | "calendars";

export const TIME_GROUPS: Record<TimeGroup, readonly string[]> = {
  /* Time zones and formats: converter, meeting planner, UTC / ISO 8601, daylight saving, military time */
  zones: [
    "timezone-converter",
    "world-clock-meeting-planner",
    "utc-iso8601-converter",
    "dst-transition-checker",
    "military-time-converter",
    "time-zone-difference-calculator",
    "business-hours-checker",
    "epoch-batch-converter",
    "date-format-converter",
  ],
  /* Date maths, working days and schedules */
  schedules: [
    "add-subtract-time-calculator",
    "working-days-calculator",
    "countdown-target-calculator",
    "recurring-dates-generator",
    "pay-period-schedule-generator",
    "week-number-calculator",
    "quarter-fiscal-year-calculator",
    "period-progress-calculator",
    "sleep-cycle-bedtime-calculator",
    "work-schedule-block-builder",
    "chronological-date-sorter",
  ],
  /* Calendars, leap years and astronomy */
  calendars: [
    "leap-year-checker",
    "monthly-calendar-generator",
    "yearly-calendar-generator",
    "day-of-week-finder",
    "moon-phase-calculator",
    "sunrise-sunset-calculator",
    "roman-numeral-date-converter",
    "time-unit-converter",
    "zodiac-birthstone-finder",
    "solstice-equinox-finder",
  ],
};

const GROUP_BY_SLUG = new Map<string, TimeGroup>(
  (Object.entries(TIME_GROUPS) as [TimeGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export const TIME_TOOL_SLUGS: ReadonlySet<string> = new Set(GROUP_BY_SLUG.keys());

export function timeGroupOf(slug: string): TimeGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}

/** "working-days-calculator" -> "workingDaysCalculator": the key stem used for per-tool extra guide copy (guide.time.x.<stem>). */
export function timeExtraKey(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}
