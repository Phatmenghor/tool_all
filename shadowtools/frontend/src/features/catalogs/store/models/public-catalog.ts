/* Request and response models of the public catalog service. */
export interface GroupChip {
  id: string;
  name: string;
  slug: string;
  status: string;
}

export interface ToolSearchBody {
  search?: string;
  catalogSlug?: string;
  groupSlug?: string;
  pageNo?: number;
  pageSize?: number;
}

/** Minimal tool row returned for picker lists. */
export interface ToolHit {
  slug: string;
  name: string;
  catalogName?: string;
}
