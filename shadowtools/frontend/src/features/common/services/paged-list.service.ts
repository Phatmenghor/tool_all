/* One service for every admin list: POST a search/paging/filter body to an endpoint, get a page back. */
import { axiosClientWithAuth } from "@/utils/axios";
import type { PagedData, PagedParams } from "@/features/common/store/models/paged";

/** Fetches one page of rows from a body-based list endpoint. */
export async function fetchPagedList<T>(endpoint: string, params: PagedParams): Promise<PagedData<T>> {
  const res = await axiosClientWithAuth.post<{ data: PagedData<T> }>(endpoint, params);
  return res.data.data;
}
