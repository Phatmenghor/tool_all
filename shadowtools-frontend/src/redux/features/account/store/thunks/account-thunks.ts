/**
 * Account feature thunks: today's usage / plan limits (works for anonymous visitors too), saved tools, history, subscription.
 */
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import { getToken } from "@/utils/local-storage/token";
import { JobResponse, Paged, Plan, ToolSummary, UsageSnapshot } from "@/types/catalog";

export const fetchUsageService = createApiThunk<UsageSnapshot, void>(
  "account/usage",
  async () => {
    // Send the token when we have one so the allowance reflects the signed-in plan.
    const client = getToken() ? axiosClientWithAuth : axiosClient;
    return (await client.get("/api/v1/public/usage")).data.data;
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

export interface SubscriptionView {
  plan: Plan;
  subscription: { planCode: string; status: string; provider: string; periodEnd?: string | null } | null;
  paymentsAvailable: boolean;
}

export const fetchSubscriptionService = createApiThunk<SubscriptionView, void>(
  "account/subscription",
  async () => (await axiosClientWithAuth.get("/api/v1/account/subscription")).data.data
);

export const checkoutService = createApiThunk<void, { plan: string }>("account/checkout", async (body) => {
  await axiosClientWithAuth.post("/api/v1/account/subscription/checkout", body);
});

export const fetchBillingService = createApiThunk<
  Paged<{ id: string; amountCents: number; currency: string; status: string; provider: string; description?: string; createdAt: string }>,
  { pageNo: number }
>("account/billing", async (params) => (await axiosClientWithAuth.post("/api/v1/account/billing/all", params)).data.data);
