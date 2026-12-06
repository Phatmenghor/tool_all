export type ToolStatus =
  | "PLANNED"
  | "DESIGNED"
  | "IN_PROGRESS"
  | "IMPLEMENTED"
  | "TESTED"
  | "READY"
  | "BLOCKED";

export type CategoryStatus = "PLANNED" | "ACTIVE" | "DISABLED";
export type JobStatus = "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED" | "EXPIRED";

export interface CategorySummary {
  id: string;
  code: string;
  name: string;
  slug: string;
  icon?: string | null;
  description?: string | null;
  status: CategoryStatus;
  plannedTools: number;
  implementedTools: number;
  seoTitle?: string | null;
  seoDescription?: string | null;
  introContent?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  createdBy?: string | null;
  updatedBy?: string | null;
}

export interface ToolSummary {
  id: string;
  code: string;
  name: string;
  slug: string;
  categorySlug: string;
  categoryName: string;
  categoryIcon?: string | null;
  shortDescription?: string | null;
  strategy?: string;
  engineCode?: string | null;
  status: ToolStatus;
  usable: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
  createdBy?: string | null;
  updatedBy?: string | null;
}

export interface OptionField {
  name: string;
  label: string;
  type: "select" | "number" | "text" | "textarea" | "boolean" | "password" | "pageRange" | "color";
  required?: boolean;
  default?: string | number | boolean;
  min?: number;
  max?: number;
  help?: string;
  /** Khmer copy (falls back to the English field when blank). */
  labelKh?: string;
  placeholderKh?: string;
  helpKh?: string;
  exampleKh?: string;
  /** Grey hint inside an empty text box. */
  placeholder?: string;
  /** A ready-made sample the "Try an example" button fills in. */
  example?: string;
  /** Visible lines of a textarea. */
  rows?: number;
  options?: { value: string; labelKh?: string; label: string }[];
}

export interface ToolWorkspaceConfig {
  inputLabelEn?: string | null;
  inputLabelKh?: string | null;
  inputPlaceholderEn?: string | null;
  inputPlaceholderKh?: string | null;
  examples?: { label: string; labelKh?: string | null; text: string; textKh?: string | null; options?: Record<string, unknown> }[];
}

export interface ToolDefinitionJson {
  files: { label: string; labelKh?: string | null; accept: string[]; min: number; max: number } | null;
  options: OptionField[];
  output?: string;
  howTo?: string[];
  faq?: { q: string; a: string }[];
  requires?: string | null;
  extraFile?: { name: string; label: string; labelKh?: string | null; accept: string[]; required: boolean } | null;
  limitations?: string | null;
  engine?: string | null;
  workspace?: ToolWorkspaceConfig;
}

export interface ToolDetail {
  tool: ToolSummary;
  definition: ToolDefinitionJson;
  limitations?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  keywords?: string | null;
  canonicalUrl: string;
  version: string;
  presetOfSlug?: string | null;
  presetOptions?: Record<string, unknown> | null;
  related: ToolSummary[];
}

export interface CategoryDetail {
  category: CategorySummary;
  tools: ToolSummary[];
  relatedCategories: CategorySummary[];
}

export interface PlanLimits {
  maxFileMb: number;
  maxPages: number;
  batchEnabled: boolean;
  authenticated: boolean;
}

export interface JobResponse {
  id: string;
  tool: string;
  status: JobStatus;
  filename?: string | null;
  contentType?: string | null;
  sizeBytes?: number | null;
  metaJson?: string | null;
  downloadUrl?: string | null;
  expiresAt?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  durationMs?: number | null;
  createdAt: string;
}

export interface AdminToolPreview {
  detail: ToolDetail;
  engineAvailable: boolean;
  publiclyVisible: boolean;
  effectiveEngineCode: string;
  effectiveStrategy: string;
  content: { sections: AdminSection[]; faqs: AdminFaq[] };
  translations?: Record<string, ToolTranslation>;
  published?: boolean;
  enabled?: boolean;
  active?: boolean;
}

export interface AdminSection {
  id?: string | null;
  sectionKey: string;
  sectionType: string;
  titleEn: string;
  titleKh?: string | null;
  subtitleEn?: string | null;
  subtitleKh?: string | null;
  bodyHtmlEn?: string | null;
  bodyHtmlKh?: string | null;
  sortOrder: number;
  visible: boolean;
}

export interface AdminFaq {
  id?: string | null;
  questionEn: string;
  questionKh?: string | null;
  answerHtmlEn: string;
  answerHtmlKh?: string | null;
  sortOrder: number;
  active: boolean;
}

export interface ToolTranslation {
  name?: string | null;
  shortDescription?: string | null;
  description?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  keywords?: string | null;
  limitations?: string | null;
}
