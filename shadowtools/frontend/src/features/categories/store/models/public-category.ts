/* Request models of the public category service. */
export interface ToolSearchBody {
  search?: string;
  categorySlug?: string;
  subcategorySlug?: string;
  groupSlug?: string;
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
  featured?: boolean;
}

/** Minimal tool row returned for picker lists. */
export interface ToolHit {
  slug: string;
  name: string;
  categoryName?: string;
}
