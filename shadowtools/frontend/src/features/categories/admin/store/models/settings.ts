/* Site setting models. */
export interface SiteSetting {
  id: string;
  key: string;
  value: string | null;
  description?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
  createdBy?: string | null;
  updatedBy?: string | null;
}

export interface SettingPayload {
  key: string;
  value: string;
  description: string;
}
