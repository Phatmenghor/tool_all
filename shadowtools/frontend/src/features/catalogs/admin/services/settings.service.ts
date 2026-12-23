/* Site settings API: list, create, update, delete (the table list uses the paged list endpoint). */
import { axiosClientWithAuth } from "@/utils/axios";
import type { SettingPayload, SiteSetting } from "../store/models/settings";

const API = "/api/v1/admin/settings";

/** Paged list endpoint used by the settings table. */
export const SETTINGS_LIST_ENDPOINT = `${API}/all`;

/** All settings. */
export async function fetchSettings(): Promise<SiteSetting[]> {
  return (await axiosClientWithAuth.get(API)).data.data;
}

/** Creates a setting. */
export async function createSetting(payload: SettingPayload): Promise<SiteSetting> {
  return (await axiosClientWithAuth.post(API, payload)).data.data;
}

/** Updates a setting's value and description. */
export async function updateSetting({
  key,
  value,
  description,
}: Omit<SettingPayload, "description"> & { description?: string }): Promise<SiteSetting> {
  return (await axiosClientWithAuth.put(`${API}/${key}`, { value, description })).data.data;
}

/** Deletes a setting by key. */
export async function deleteSetting(key: string): Promise<void> {
  await axiosClientWithAuth.delete(`${API}/${key}`);
}
