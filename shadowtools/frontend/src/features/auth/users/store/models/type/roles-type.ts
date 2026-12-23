/* Role models used by the roles service, hook and screens. */
export interface RoleModel {
  id: string;
  code: string;
  name: string;
  description: string;
  userCount: number;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string | null;
  updatedBy?: string | null;
}

export interface RolePayload {
  code?: string;
  name: string;
  description?: string;
}
