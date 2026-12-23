/* The 20 Project & Productivity Tools, grouped the way people use them. Used for icons/colours (tool-visual) and for the friendly guide copy (tool-guide).
 * The category itself lives in the backend (category/project-productivity-tools.json); this file only classifies slugs. */

export type ProjGroup = "plan" | "docs" | "print";

const PROJ_GROUPS: Record<ProjGroup, readonly string[]> = {
  plan: [
    "timesheet-billable-hours-generator",
    "project-milestone-deadline-planner",
    "sprint-velocity-capacity-planner",
    "pert-three-point-estimator",
    "eisenhower-task-prioritizer",
    "okr-goal-progress-calculator",
    "risk-matrix-score-calculator",
    "decision-weighted-scoring-matrix",
    "pomodoro-session-log-calculator",
    "kanban-wip-limit-throughput-calculator",
    "meeting-cost-calculator",
    "story-point-velocity-forecaster",
  ],
  docs: [
    "raci-responsibility-matrix-builder",
    "meeting-agenda-minutes-formatter",
    "team-standup-report-formatter",
    "retrospective-action-board-formatter",
  ],
  print: ["habit-tracker-printable-pdf", "daily-weekly-planner-pdf", "checklist-markdown-to-printable-pdf", "swot-analysis-matrix-pdf"],
};

const GROUP_BY_SLUG = new Map<string, ProjGroup>(
  (Object.entries(PROJ_GROUPS) as [ProjGroup, readonly string[]][]).flatMap(([g, slugs]) => slugs.map((s) => [s, g] as const)),
);

export function projGroupOf(slug: string): ProjGroup | null {
  return GROUP_BY_SLUG.get(slug) ?? null;
}
