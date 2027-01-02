/** Types for categories. */
import type { Paged } from "@/lib/api-contract";
export type ToolStatus = "PLANNED" | "DESIGNED" | "IN_PROGRESS" | "IMPLEMENTED" | "TESTED" | "READY" | "BLOCKED";

export type CategoryStatus = "PLANNED" | "ACTIVE" | "DISABLED";

/** 0 = category, 1 = subcategory. */
type CategoryLevel = 0 | 1;

export interface CategorySummary {
  id: string;
  code: string;
  name: string;
  slug: string;
  /** Slugs joined by "/", e.g. developer-tools/nginx-tools. */
  path: string;
  level: CategoryLevel;
  parentId?: string | null;
  parentSlug?: string | null;
  icon?: string | null;
  description?: string | null;
  status: CategoryStatus;
  childCount: number;
  toolCount: number;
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

/** One node of the category tree (category -> subcategory -> group). */
export interface CategoryNode extends Omit<CategorySummary, "createdAt" | "updatedAt" | "createdBy" | "updatedBy"> {
  children: CategoryNode[];
}

export interface CategoryCrumb {
  name: string;
  slug: string;
  path: string;
  level: CategoryLevel;
}

export type ToolTestStatus = "SUCCESS" | "PENDING";

export interface ToolSummary {
  id: string;
  code: string;
  name: string;
  slug: string;
  categorySlug: string;
  categoryName: string;
  categoryIcon?: string | null;
  subcategorySlug?: string | null;
  subcategoryName?: string | null;
  /** Primary node path, e.g. developer-tools/nginx-tools. */
  path?: string | null;
  shortDescription?: string | null;
  strategy?: string;
  engineCode?: string | null;
  status: ToolStatus;
  usable: boolean;
  /** Admin list only: the owner's own "previewed/tested" mark. */
  testStatus?: ToolTestStatus;
  featured?: boolean;
  popular?: boolean;
  isNew?: boolean;
  sortOrder?: number;
  /** True when the tool is shown in this node through a link, not its primary placement. */
  linked?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
  createdBy?: string | null;
  updatedBy?: string | null;
}

export interface OptionField {
  name: string;
  label: string;
  type: "select" | "number" | "text" | "textarea" | "boolean" | "password" | "pageRange" | "color" | "timezone" | "utcOffset";
  required?: boolean;
  default?: string | number | boolean;
  min?: number;
  max?: number;
  /** Quick-pick values under a number box (image studio). */
  presets?: { value: number; label?: string }[];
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

interface ToolWorkspaceConfig {
  inputLabelEn?: string | null;
  inputLabelKh?: string | null;
  inputPlaceholderEn?: string | null;
  inputPlaceholderKh?: string | null;
  examples?: { label: string; labelKh?: string | null; text: string; options?: Record<string, unknown> }[];
}

export interface ToolDefinitionJson {
  files: { label: string; accept: string[]; min: number; max: number } | null;
  options: OptionField[];
  output?: string;
  howTo?: string[];
  faq?: { q: string; a: string }[];
  requires?: string | null;
  extraFile?: { name: string; label: string; accept: string[]; required: boolean } | null;
  engine?: string | null;
  workspace?: ToolWorkspaceConfig;
}

export interface ToolDetail {
  tool: ToolSummary;
  definition: ToolDefinitionJson;
  seoTitle?: string | null;
  seoDescription?: string | null;
  canonicalUrl: string;
  version: string;
  presetOfSlug?: string | null;
  presetOptions?: Record<string, unknown> | null;
  related: ToolSummary[];
  /** Category > subcategory [> group] trail of the tool's primary placement. */
  breadcrumbs?: CategoryCrumb[];
  /** Extra nodes the tool is linked into. */
  links?: CategorySummary[];
}

/** Everything a category, subcategory or group page needs (POST /public/categories/node). */
export interface CategoryNodeData {
  node: CategorySummary;
  breadcrumbs: CategoryCrumb[];
  children: CategorySummary[];
  tools: Paged<ToolSummary>;
  featuredTools: ToolSummary[];
  popularTools: ToolSummary[];
  relatedNodes: CategorySummary[];
}

/** Body of the node call. */
export interface CategoryNodeRequest {
  path: string[];
  search?: string;
  featured?: boolean;
  popular?: boolean;
  strategy?: string;
  pageNo?: number;
  pageSize?: number;
  sortBy?: string;
  sortDirection?: "asc" | "desc";
}

/** Old top-level slug and where it lives now. */
export interface CategoryRedirect {
  oldSlug: string;
  path: string;
}

export interface AdminToolPreview {
  detail: ToolDetail;
  engineAvailable: boolean;
  publiclyVisible: boolean;
  effectiveEngineCode: string;
  effectiveStrategy: string;
  content: { sections: AdminSection[]; faqs: AdminFaq[] };
  translations?: Record<string, ToolTranslation>;
}

export interface AdminSection {
  id?: string | null;
  sectionKey: string;
  sectionType: string;
  titleEn: string;
  titleKh?: string | null;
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
  seoTitle?: string | null;
  seoDescription?: string | null;
}
