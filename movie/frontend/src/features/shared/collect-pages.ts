import type { PaginationResponse } from "@/lib/api-contract";

/** Collects rows in order until the API reports the last page. */
export async function collectPages<T>(load: (pageNo: number) => Promise<PaginationResponse<T>>) {
  const rows: T[] = [];
  for (let pageNo = 1; ; pageNo++) {
    const page = await load(pageNo);
    rows.push(...page.content);
    if (!page.hasNext) return rows;
  }
}
