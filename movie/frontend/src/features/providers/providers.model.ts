import type { ProviderCode } from "@/features/movies";

export type Provider = {
  id: string;
  provider_code: ProviderCode;
  display_name: string;
  enabled: boolean;
  priority: number;
  manual_upload_enabled: boolean;
  auto_upload_available: boolean;
  connection_status: string;
  last_verified_at: string | null;
  health_status: string;
  failure_count: number;
  last_error_code: string | null;
  last_checked_at: string | null;
  account_configured: boolean;
  upload_quota: number | null;
  config_keys: number | null;
  allowed_origins?: string[];
  capabilities: {
    url_validation: boolean;
    official_embed: boolean;
    manual_upload: boolean;
    remote_verification: boolean;
    seek_resume: boolean;
    player_events: string;
    api_upload: boolean;
  };
};

export type ProviderUpdatePayload = Pick<Provider,
  "display_name" | "enabled" | "priority" | "manual_upload_enabled" | "allowed_origins"
>;

export interface ProviderTestResult {
  ok: boolean;
  code: string;
}

export type ProviderHealth = Pick<Provider, "provider_code" | "health_status" | "failure_count" | "last_error_code" | "last_checked_at"> & {
  provider_id: string;
  status: string;
  movies: number;
};

export type ProviderRequest = ProviderUpdatePayload;

export interface UpdateProviderParams {
  providerId: string;
  providerData: ProviderRequest;
}

export interface ProvidersState {
  items: Provider[];
  isLoading: boolean;
  error: string | null;
  testingId: string | null;
  updatingId: string | null;
}
