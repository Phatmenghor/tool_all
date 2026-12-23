/* Request and response models of the category admin API (docs/api/categories.md section 3). */
import type { CategoryStatus, CategorySummary } from "@/features/categories";

/** Texts of one language of a node. */
export interface CategoryTranslation {
  name: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  introContent: string;
}

type CategoryTranslations = { en: CategoryTranslation; kh: CategoryTranslation };

/** Body of create / update. `parentId` is only honoured on create (use move afterwards). */
export interface CategoryPayload {
  parentId?: string | null;
  name: string;
  slug: string;
  icon?: string;
  description?: string;
  status?: CategoryStatus;
  featured?: boolean;
  seoTitle?: string;
  seoDescription?: string;
  introContent?: string;
  translations?: Partial<CategoryTranslations>;
}

/** A node with its stored translations (admin "get"). */
export interface CategoryDetail extends CategorySummary {
  translations?: Partial<CategoryTranslations>;
}

/** Body of the placement calls. */
export interface ToolPlacementBody {
  toolId: string;
  subcategoryId: string;
  groupId?: string | null;
}

/** Nodes a tool is linked into. */
export interface ToolLinks {
  toolId: string;
  links: CategorySummary[];
}
