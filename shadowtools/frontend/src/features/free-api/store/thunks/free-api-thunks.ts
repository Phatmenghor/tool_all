/* Free API account side (API keys, usage, statistics, admin policy): Redux thunks over the api-keys service. */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import * as api from "../../services/api-keys.service";
import type { ApiKey, ApiKeyStatistics, ApiKeyUsage, CreateKeyRequest, KeyAction } from "../models/free-api-models";

export type { FreeApiPolicy } from "../../services/api-keys.service";

export const fetchApiKeysService = createApiThunk<ApiKey[], void>("freeApi/fetchKeys", () => api.fetchApiKeys());

export const createApiKeyService = createApiThunk<ApiKey, CreateKeyRequest>("freeApi/createKey", api.createApiKey);

export const renameApiKeyService = createApiThunk<ApiKey, { id: number; name: string }>("freeApi/renameKey", ({ id, name }) =>
  api.renameApiKey(id, name),
);

export const runApiKeyActionService = createApiThunk<ApiKey, { id: number; action: KeyAction; extendDays?: number }>(
  "freeApi/keyAction",
  ({ id, action, extendDays }) => api.runApiKeyAction(id, action, extendDays),
);

export const deleteApiKeyService = createApiThunk<number, number>("freeApi/deleteKey", async (id) => {
  await api.deleteApiKey(id);
  return id;
});

export const fetchApiKeyUsageService = createApiThunk<ApiKeyUsage, number>("freeApi/usage", api.fetchApiKeyUsage);

export const fetchApiKeyStatisticsService = createApiThunk<ApiKeyStatistics, number>("freeApi/statistics", api.fetchApiKeyStatistics);

export const fetchFreeApiPolicyService = createApiThunk<api.FreeApiPolicy, void>("freeApi/fetchPolicy", () => api.fetchFreeApiPolicy());

export const saveFreeApiPolicyService = createApiThunk<api.FreeApiPolicy, api.FreeApiPolicy>("freeApi/savePolicy", api.saveFreeApiPolicy);
