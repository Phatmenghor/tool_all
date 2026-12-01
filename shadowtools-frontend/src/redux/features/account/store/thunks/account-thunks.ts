/**
 * Account feature thunks: plan limits (works for anonymous visitors too), saved tools and history.
 */
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import { getToken } from "@/utils/local-storage/token";
import { JobResponse, Paged, ToolSummary, PlanLimits } from "@/types/catalog";

export const fetchPlanLimitsService = createApiThunk<PlanLimits, void>(
  "account/planLimits",
  async () => {
    // Send the token when we have one so the limits reflect the signed-in plan.
    const client = getToken() ? axiosClientWithAuth : axiosClient;
    return (await client.get("/api/v1/public/plans/me")).data.data;
  },
  { logError: false }
);

export const fetchFavoriteIdsService = createApiThunk<ToolSummary[], void>(
  "account/favorites",
  async () => (await axiosClientWithAuth.get("/api/v1/account/favorites")).data.data,
  { logError: false }
);

export const addFavoriteToolService = createApiThunk<string, string>("account/addFavorite", async (toolId) => {
  await axiosClientWithAuth.put(`/api/v1/account/favorites/${toolId}`);
  return toolId;
});

export const removeFavoriteToolService = createApiThunk<string, string>("account/removeFavorite", async (toolId) => {
  await axiosClientWithAuth.delete(`/api/v1/account/favorites/${toolId}`);
  return toolId;
});

export const fetchHistoryService = createApiThunk<Paged<JobResponse>, { pageNo: number; pageSize?: number }>(
  "account/history",
  async (params) => (await axiosClientWithAuth.post("/api/v1/account/jobs/all", params)).data.data
);
