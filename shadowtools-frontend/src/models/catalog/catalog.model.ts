export type ToolStatus =
  | "PLANNED"
  | "DESIGNED"
  | "IN_PROGRESS"
  | "IMPLEMENTED"
  | "TESTED"
  | "READY"
  | "BLOCKED";

export type CategoryStatus = "PLANNED" | "ACTIVE" | "DISABLED";
export type ToolTier = "FREE" | "FREEMIUM" | "PRO" | "BUSINESS";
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
  tier: ToolTier;
  premium: boolean;
  status: ToolStatus;
  usable: boolean;
  featured: boolean;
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
  options?: { value: string; label: string }[];
}

export interface ToolDefinitionJson {
  files: { label: string; accept: string[]; min: number; max: number } | null;
  options: OptionField[];
  output?: string;
  howTo?: string[];
  faq?: { q: string; a: string }[];
  requires?: string | null;
  extraFile?: { name: string; label: string; accept: string[]; required: boolean } | null;
  limitations?: string | null;
  engine?: string | null;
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
  related: ToolSummary[];
}

export interface CategoryDetail {
  category: CategorySummary;
  tools: ToolSummary[];
  relatedCategories: CategorySummary[];
}

export interface BlogSummary {
  id: string;
  slug: string;
  title: string;
  summary?: string | null;
  status: string;
  publishedAt?: string | null;
}

export interface BlogDetail extends BlogSummary {
  body: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  relatedToolSlugs?: string | null;
}

export interface Plan {
  code: string;
  name: string;
  priceCents: number;
  currency: string;
  maxFileMb: number;
  maxPages: number;
  jobsPerDay: number;
  adsEnabled: boolean;
  premiumTools: boolean;
  batchEnabled: boolean;
  description?: string | null;
}

export interface UsageSnapshot {
  plan: string;
  maxFileMb: number;
  maxPages: number;
  jobsPerDay: number;
  usedToday: number;
  remaining: number;
  adsEnabled: boolean;
  premiumTools: boolean;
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
