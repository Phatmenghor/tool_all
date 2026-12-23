/* Admin catalogs API: list, create, update, delete (the table list uses the paged list endpoint). */
import { axiosClientWithAuth } from "@/utils/axios";
import type { CatalogSummary } from "@/features/catalogs";
import type { CatalogPayload } from "../store/models/catalog-payload";

const API = "/api/v1/admin/catalogs";

/** Paged list endpoint used by the catalogs table. */
export const CATALOGS_LIST_ENDPOINT = `${API}/all`;

/** All catalogs. */
export async function fetchCatalogs(): Promise<CatalogSummary[]> {
  return (await axiosClientWithAuth.get(API)).data.data;
}

/** Creates a catalog. */
export async function createCatalog(payload: CatalogPayload): Promise<CatalogSummary> {
  return (await axiosClientWithAuth.post(API, payload)).data.data;
}

/** Updates a catalog. */
export async function updateCatalog(id: string, payload: CatalogPayload): Promise<CatalogSummary> {
  return (await axiosClientWithAuth.put(`${API}/${id}`, payload)).data.data;
}

/** Deletes a catalog. */
export async function deleteCatalog(id: string): Promise<void> {
  await axiosClientWithAuth.delete(`${API}/${id}`);
}
