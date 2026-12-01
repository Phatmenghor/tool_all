export enum Status {
  ALL = "ALL",
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
}

export enum ModalMode {
  CREATE_MODE = "create",
  UPDATE_MODE = "update",
}

export enum UserRole {
  ALL = "ALL",
  ADMIN = "ADMIN",
  EDITOR = "EDITOR",
  USER = "USER",
}

export enum CategoryStatus {
  ALL = "ALL",
  ACTIVE = "ACTIVE",
  PLANNED = "PLANNED",
  DISABLED = "DISABLED",
}

export enum ToolStatus {
  ALL = "ALL",
  PLANNED = "PLANNED",
  IMPLEMENTED = "IMPLEMENTED",
  TESTED = "TESTED",
  READY = "READY",
  DISABLED = "DISABLED",
}

export enum ToolTier {
  FREE = "FREE",
  FREEMIUM = "FREEMIUM",
  PRO = "PRO",
}

export enum JobStatus {
  ALL = "ALL",
  QUEUED = "QUEUED",
  PROCESSING = "PROCESSING",
  COMPLETED = "COMPLETED",
  FAILED = "FAILED",
}

export enum PlanCode {
  FREE = "FREE",
  PRO = "PRO",
  BUSINESS = "BUSINESS",
}

export enum BlogStatus {
  DRAFT = "DRAFT",
  PUBLISHED = "PUBLISHED",
}
