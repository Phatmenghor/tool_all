import type { BaseGetAllRequest } from "@/utils/common/get-all-request";
import type { Classification } from "../shared/classification";

export type Group = Classification;

export interface GroupFilters {
  search: string;
  pageNo: number;
  pageSize: number;
}

export type AllGroupsRequest = BaseGetAllRequest;

export type GroupRequest = Pick<Group, "name"> &
  Partial<Pick<Group, "name_km" | "description" | "sort_order" | "status">>;

export interface UpdateGroupParams {
  groupId: string;
  groupData: GroupRequest;
}
