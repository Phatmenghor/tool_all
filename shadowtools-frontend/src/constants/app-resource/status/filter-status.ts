import {
  BlogStatus,
  CategoryStatus,
  JobStatus,
  PlanCode,
  Status,
  ToolStatus,
  ToolTier,
  UserRole,
} from "./status";

export const STATUS_FILTER = [
  { value: Status.ALL, label: "All Status" },
  { value: Status.ACTIVE, label: "Active" },
  { value: Status.INACTIVE, label: "Inactive" },
];

export const STATUS_OPTIONS = [
  { value: Status.ACTIVE, label: "Active" },
  { value: Status.INACTIVE, label: "Inactive" },
];

export const USER_ROLE_FILTER = [
  { value: UserRole.ALL, label: "All Roles" },
  { value: UserRole.ADMIN, label: "Admin" },
  { value: UserRole.EDITOR, label: "Editor" },
  { value: UserRole.USER, label: "User" },
];

export const USER_ROLE_OPTIONS = USER_ROLE_FILTER.filter((r) => r.value !== UserRole.ALL);

export const CATEGORY_STATUS_FILTER = [
  { value: CategoryStatus.ALL, label: "All Categories" },
  { value: CategoryStatus.ACTIVE, label: "Active" },
  { value: CategoryStatus.PLANNED, label: "Planned" },
  { value: CategoryStatus.DISABLED, label: "Disabled" },
];

export const CATEGORY_STATUS_OPTIONS = CATEGORY_STATUS_FILTER.filter((s) => s.value !== CategoryStatus.ALL);

export const TOOL_STATUS_FILTER = [
  { value: ToolStatus.ALL, label: "All Tools" },
  { value: ToolStatus.PLANNED, label: "Planned" },
  { value: ToolStatus.IMPLEMENTED, label: "Implemented" },
  { value: ToolStatus.TESTED, label: "Tested" },
  { value: ToolStatus.READY, label: "Ready" },
  { value: ToolStatus.DISABLED, label: "Disabled" },
];

export const TOOL_STATUS_OPTIONS = TOOL_STATUS_FILTER.filter((s) => s.value !== ToolStatus.ALL);

export const TOOL_TIER_OPTIONS = [
  { value: ToolTier.FREE, label: "Free" },
  { value: ToolTier.FREEMIUM, label: "Freemium" },
  { value: ToolTier.PRO, label: "Pro" },
];

export const JOB_STATUS_FILTER = [
  { value: JobStatus.ALL, label: "All Jobs" },
  { value: JobStatus.QUEUED, label: "Queued" },
  { value: JobStatus.PROCESSING, label: "Processing" },
  { value: JobStatus.COMPLETED, label: "Completed" },
  { value: JobStatus.FAILED, label: "Failed" },
];

export const PLAN_CODE_OPTIONS = [
  { value: PlanCode.FREE, label: "Free" },
  { value: PlanCode.PRO, label: "Pro" },
  { value: PlanCode.BUSINESS, label: "Business" },
];

export const BLOG_STATUS_OPTIONS = [
  { value: BlogStatus.DRAFT, label: "Draft" },
  { value: BlogStatus.PUBLISHED, label: "Published" },
];
