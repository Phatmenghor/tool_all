import type { BaseGetAllRequest } from "@/utils/common/get-all-request";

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

export interface RoleFilters {
  search: string;
  pageNo: number;
  pageSize: number;
}

export type AllRolesRequest = BaseGetAllRequest;

export interface UpdateRoleParams {
  roleId: string;
  roleData: RolePayload;
}
