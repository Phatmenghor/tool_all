/** Utility: get all request (common). */
export interface BaseGetAllRequest {
  search?: string;
  pageNo?: number;
  pageSize?: number;
  sortBy?: string;
  sortDirection?: string;
}
