import type { ApiResponse } from "@/lib/api-contract";
import type { Provider, ProviderUpdatePayload, ProviderTestResult, ProviderHealth } from "./providers.model";
import { axiosClientWithAuth } from "@/utils/axios";

export async function fetchAdminProviders(signal?: AbortSignal) {
  const response = await axiosClientWithAuth.get<ApiResponse<Provider[]>>(
    "/api/v1/admin/providers", { signal },
  );
  return response.data.data;
}

export async function fetchAdminProviderById(id: string, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.get<ApiResponse<Provider>>(
    `/api/v1/admin/providers/${encodeURIComponent(id)}`, { signal },
  );
  return response.data.data;
}

export async function updateAdminProvider(id: string, data: ProviderUpdatePayload) {
  const response = await axiosClientWithAuth.put<ApiResponse<Provider>>(
    `/api/v1/admin/providers/${encodeURIComponent(id)}`, data,
  );
  return response.data.data;
}

export async function testAdminProvider(id: string) {
  const response = await axiosClientWithAuth.post<ApiResponse<ProviderTestResult>>(
    `/api/v1/admin/providers/${encodeURIComponent(id)}/test`,
  );
  return response.data.data;
}

export async function fetchAdminProviderHealth() {
  const response = await axiosClientWithAuth.get<ApiResponse<ProviderHealth[]>>(
    "/api/v1/admin/providers/health",
  );
  return response.data.data;
}
