/* API keys and free-API policy: calls to the platform with the signed-in user's token; answers are validated with zod. */
import { z } from "zod";
import { axiosClientWithAuth } from "@/utils/axios";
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
} from "../store/models/free-api-models";

const API = "/api/v1/api-keys";
const POLICY_API = "/api/v1/admin/free-api";

/** Platform-wide limits of the free API (retention, rate limits, modules). */
export type FreeApiPolicy = Record<string, number | boolean>;

/** All keys of the signed-in owner, without pagination. */
export async function fetchApiKeys(): Promise<ApiKey[]> {
  return z.array(apiKeySchema).parse((await axiosClientWithAuth.get(`${API}/all`)).data.data);
}

/** Creates a key; the secret in the answer is shown once. */
export async function createApiKey(body: CreateKeyRequest): Promise<ApiKey> {
  return apiKeySchema.parse((await axiosClientWithAuth.post(API, createKeySchema.parse(body))).data.data);
}

/** Renames a key. */
export async function renameApiKey(id: number, name: string): Promise<ApiKey> {
  return apiKeySchema.parse((await axiosClientWithAuth.patch(`${API}/${id}`, { name })).data.data);
}

/** Extend, regenerate, enable, disable, reset and revoke share one route shape. */
export async function runApiKeyAction(id: number, action: KeyAction, extendDays?: number): Promise<ApiKey> {
  const body = action === "extend" ? { extendDays } : undefined;
  return apiKeySchema.parse((await axiosClientWithAuth.post(`${API}/${id}/${action}`, body)).data.data);
}

/** Deletes a key. */
export async function deleteApiKey(id: number): Promise<void> {
  await axiosClientWithAuth.delete(`${API}/${id}`);
}

/** Usage counters of one key. */
export async function fetchApiKeyUsage(id: number): Promise<ApiKeyUsage> {
  return apiKeyUsageSchema.parse((await axiosClientWithAuth.get(`${API}/${id}/usage`)).data.data);
}

/** Statistics of one key. */
export async function fetchApiKeyStatistics(id: number): Promise<ApiKeyStatistics> {
  return apiKeyStatisticsSchema.parse((await axiosClientWithAuth.get(`${API}/${id}/statistics`)).data.data);
}

/** Admin: reads the free-API policy. */
export async function fetchFreeApiPolicy(): Promise<FreeApiPolicy> {
  return (await axiosClientWithAuth.get(POLICY_API)).data.policy;
}

/** Admin: saves the free-API policy. */
export async function saveFreeApiPolicy(policy: FreeApiPolicy): Promise<FreeApiPolicy> {
  return (await axiosClientWithAuth.put(POLICY_API, policy)).data.policy;
}
