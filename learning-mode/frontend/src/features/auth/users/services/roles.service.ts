/* Roles API: list, create, update, delete. */
import { axiosClientWithAuth } from "@/utils/axios";
import type { RoleModel, RolePayload } from "../store/models/type/roles-type";

const API = "/api/v1/admin/roles";

/** Paged list endpoint used by the roles table. */
export const ROLES_LIST_ENDPOINT = `${API}/all`;

/** All roles (for dropdowns). */
export async function fetchRoles(): Promise<RoleModel[]> {
  const res = await axiosClientWithAuth.get<{ data: RoleModel[] }>(API);
  return res.data.data ?? [];
}

/** Creates a role. */
export async function createRole(payload: RolePayload): Promise<RoleModel> {
  return (await axiosClientWithAuth.post(API, payload)).data.data;
}

/** Updates a role. */
export async function updateRole(id: string, payload: RolePayload): Promise<RoleModel> {
  return (await axiosClientWithAuth.put(`${API}/${id}`, payload)).data.data;
}

/** Deletes a role. */
export async function deleteRole(id: string): Promise<void> {
  await axiosClientWithAuth.delete(`${API}/${id}`);
}
