/**
 * Account feature thunks: saved tools and history.
 */
import { axiosClientWithAuth } from "@/utils/axios";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import { JobResponse, Paged, ToolSummary } from "@/features/catalogs";

export const fetchFavoriteIdsService = createApiThunk<ToolSummary[], void>(
  "account/favorites",
  async () => (await axiosClientWithAuth.get("/api/v1/account/favorites")).data.data,
  { logError: false }
);

export const addFavoriteToolService = createApiThunk<ToolSummary | undefined, string>(
  "account/addFavorite",
  async (toolId) => (await axiosClientWithAuth.put(`/api/v1/account/favorites/${toolId}`)).data?.data
);

export const removeFavoriteToolService = createApiThunk<string, string>("account/removeFavorite", async (toolId) => {
  await axiosClientWithAuth.delete(`/api/v1/account/favorites/${toolId}`);
  return toolId;
});

export const fetchHistoryService = createApiThunk<Paged<JobResponse>, { pageNo: number; pageSize?: number }>(
  "account/history",
  async (params) => (await axiosClientWithAuth.post("/api/v1/account/jobs/all", params)).data.data
);
