import { fetchAdminGroups, fetchAdminGroupById, createAdminGroup, updateAdminGroup, deleteAdminGroup } from "./groups.service";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import { createCrudSelectors, createCrudSlice, createCrudStateHook, type PagedData } from "@/redux/store/crud-factory";
import type { Group, GroupFilters, AllGroupsRequest, GroupRequest, UpdateGroupParams } from "./groups.model";

export const fetchAllGroupsService = createApiThunk<PagedData<Group>, AllGroupsRequest>(
  "groups/fetchAll",
  fetchAdminGroups,
);

export const fetchGroupByIdService = createApiThunk<Group, string>(
  "groups/fetchById",
  fetchAdminGroupById,
);

export const createGroupService = createApiThunk<Group, GroupRequest>(
  "groups/create",
  createAdminGroup,
);

export const updateGroupService = createApiThunk<Group, UpdateGroupParams>(
  "groups/update",
  async ({ groupId, groupData }) =>
    updateAdminGroup(groupId, groupData),
);

export const deleteGroupService = createApiThunk<Group, string>(
  "groups/delete",
  deleteAdminGroup,
);

export const GROUP_DEFAULT_FILTERS: GroupFilters = {
  search: "",
  pageNo: 1,
  pageSize: 15,
};

const groupsSlice = createCrudSlice<Group, GroupFilters>({
  name: "groups",
  initialFilters: GROUP_DEFAULT_FILTERS,
  thunks: {
    fetchAll: fetchAllGroupsService,
    fetchById: fetchGroupByIdService,
    create: createGroupService,
    update: updateGroupService,
    remove: deleteGroupService,
  },
});

export const {
  setSearchFilter, setPageNo, setPageSize, setFilters, hydrateFilters,
  clearError, clearSelected, resetFilters, resetState,
} = groupsSlice.actions;
export const groupsSelectors = createCrudSelectors<Group, GroupFilters>("groups");
export const {
  selectError, selectFilters, selectIsLoading, selectIsFetchingDetail,
  selectOperations, selectPagination,
} = groupsSelectors;

export const useGroupsState = createCrudStateHook(groupsSelectors);

const groupsReducer = groupsSlice.reducer;
export default groupsReducer;
