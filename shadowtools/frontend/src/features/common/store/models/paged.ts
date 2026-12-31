/* Shared paged-list response and request body types. */
export interface PagedData<T> {
  content: T[];
  pageNo: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
}

export type PagedParams = Record<string, unknown>;
