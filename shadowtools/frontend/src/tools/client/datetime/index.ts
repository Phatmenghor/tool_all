/* Curated Date & Time Tools (5): slug -> browser engine. */
import { noFiles, type Options, type ReportData, type ReportEngine } from "../shared/report";
import { addSubtractTimeCalculator, countdownTargetCalculator, workingDaysCalculator } from "./schedules";
import { timezoneConverter, worldClockMeetingPlanner } from "./zones";

const tool =
  (fn: (o: Options) => ReportData): ReportEngine =>
  ({ options, files }) => {
    noFiles(files);
    return fn(options);
  };

export const DATETIME_ENGINES: Record<string, ReportEngine> = {
  "timezone-converter": tool(timezoneConverter),
  "world-clock-meeting-planner": tool(worldClockMeetingPlanner),
  "add-subtract-time-calculator": tool(addSubtractTimeCalculator),
  "working-days-calculator": tool(workingDaysCalculator),
  "countdown-target-calculator": tool(countdownTargetCalculator),
};
