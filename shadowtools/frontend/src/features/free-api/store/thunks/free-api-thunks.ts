/**
 * Free API - async thunks for the account side (API keys, usage, statistics).
 * They call the platform with the signed-in user's token; the playground itself talks to the
 * free API through services/free-api.service.ts.
 */
import { axiosClientWithAuth } from "@/utils/axios";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import { z } from "zod";
import {
  ApiKey,
  ApiKeyStatistics,
  ApiKeyUsage,
  CreateKeyRequest,
  KeyAction,
  apiKeySchema,
  apiKeyStatisticsSchema,
  apiKeyUsageSchema,
  createKeySchema,
} from "../models/free-api-models";

/** All keys of the signed-in owner, without pagination. */
export const fetchApiKeysService = createApiThunk<ApiKey[], void>("freeApi/fetchKeys", async () =>
  z.array(apiKeySchema).parse((await axiosClientWithAuth.get("/api/v1/api-keys/all")).data.data),
);

/** Creates a key; the secret in the answer is shown once. */
export const createApiKeyService = createApiThunk<ApiKey, CreateKeyRequest>("freeApi/createKey", async (body) =>
  apiKeySchema.parse((await axiosClientWithAuth.post("/api/v1/api-keys", createKeySchema.parse(body))).data.data),
);

/** Renames an API key. */
export const renameApiKeyService = createApiThunk<ApiKey, { id: number; name: string }>("freeApi/renameKey", async ({ id, name }) =>
  apiKeySchema.parse((await axiosClientWithAuth.patch(`/api/v1/api-keys/${id}`, { name })).data.data),
);

/** extend, regenerate, enable, disable, reset and revoke share one route shape. */
export const runApiKeyActionService = createApiThunk<ApiKey, { id: number; action: KeyAction; extendDays?: number }>(
  "freeApi/keyAction",
  async ({ id, action, extendDays }) =>
    apiKeySchema.parse(
      (await axiosClientWithAuth.post(`/api/v1/api-keys/${id}/${action}`, action === "extend" ? { extendDays } : undefined)).data.data,
    ),
);

/** Deletes an API key. */
export const deleteApiKeyService = createApiThunk<number, number>("freeApi/deleteKey", async (id) => {
  await axiosClientWithAuth.delete(`/api/v1/api-keys/${id}`);
  return id;
});

/** Loads the usage numbers of one key. */
export const fetchApiKeyUsageService = createApiThunk<ApiKeyUsage, number>("freeApi/usage", async (id) =>
  apiKeyUsageSchema.parse((await axiosClientWithAuth.get(`/api/v1/api-keys/${id}/usage`)).data.data),
);

/** Loads the request statistics of one key. */
export const fetchApiKeyStatisticsService = createApiThunk<ApiKeyStatistics, number>("freeApi/statistics", async (id) =>
  apiKeyStatisticsSchema.parse((await axiosClientWithAuth.get(`/api/v1/api-keys/${id}/statistics`)).data.data),
);

/** Admin: the platform-wide limits of the free API (retention, rate limits, modules). */
export type FreeApiPolicy = Record<string, number | boolean>;

/** Loads the platform-wide Free API limits. */
export const fetchFreeApiPolicyService = createApiThunk<FreeApiPolicy, void>(
  "freeApi/fetchPolicy",
  async () => (await axiosClientWithAuth.get("/api/v1/admin/free-api")).data.policy,
);

/** Saves the platform-wide Free API limits. */
export const saveFreeApiPolicyService = createApiThunk<FreeApiPolicy, FreeApiPolicy>(
  "freeApi/savePolicy",
  async (policy) => (await axiosClientWithAuth.put("/api/v1/admin/free-api", policy)).data.policy,
);
