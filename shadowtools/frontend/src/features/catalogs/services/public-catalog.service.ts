/* Public catalog API (no sign-in): tools search, catalog list and catalog groups. */
import { axiosClient } from "@/utils/axios";
import type { CatalogSummary, Paged, ToolSummary } from "@/features/catalogs";
import type { GroupChip, ToolSearchBody } from "../store/models/public-catalog";

const API = "/api/v1/public";

/** One page of tools matching the search body, localized with `lang`. */
export async function searchPublicTools(body: ToolSearchBody, lang?: string): Promise<Paged<ToolSummary>> {
  const res = await axiosClient.post<{ data: Paged<ToolSummary> }>(`${API}/tools/all`, body, lang ? { params: { lang } } : undefined);
  return res.data.data;
}

/** Public catalogs, optionally searched on the server. */
export async function fetchPublicCatalogs(lang: string, search = ""): Promise<CatalogSummary[]> {
  const res = await axiosClient.get<{ data: CatalogSummary[] }>(`${API}/catalogs`, {
    params: search ? { search, lang } : { lang },
  });
  return res.data.data ?? [];
}

/** Groups (chips) of one catalog. */
export async function fetchCatalogGroups(catalogSlug: string, lang: string): Promise<GroupChip[]> {
  const res = await axiosClient.get<{ data: GroupChip[] }>(`${API}/catalogs/${catalogSlug}/groups`, { params: { lang } });
  return res.data.data ?? [];
}
