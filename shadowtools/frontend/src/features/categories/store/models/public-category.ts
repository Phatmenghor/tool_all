/* Request models of the public category service. */
export interface ToolSearchBody {
  search?: string;
  /** Exact tool slugs (max 50): one request for a known set of tools. */
  slugs?: string[];
  categorySlug?: string;
  subcategorySlug?: string;
  featured?: boolean;
  popular?: boolean;
  strategy?: string;
  pageNo?: number;
  pageSize?: number;
}

/** Filters of the flat category list. */
export interface CategoryListBody {
  level?: number;
  parentSlug?: string;
  search?: string;
}

/** Minimal tool row returned for picker lists. */
export interface ToolHit {
  slug: string;
  name: string;
  categoryName?: string;
}
