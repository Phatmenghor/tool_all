import {
  fetchAdminRoles,
  createAdminRole,
  updateAdminRole,
  deleteAdminRole,
} from "./roles.service";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type { PagedData } from "@/redux/store/crud-factory";
import type {
  RoleModel,
  AllRolesRequest,
  RolePayload,
  UpdateRoleParams,
  RoleFilters,
} from "./roles.model";
import {
  createCrudSlice,
  createCrudSelectors,
  createCrudStateHook,
} from "@/redux/store/crud-factory";

/** Loads a page of roles into the admin list. */
export const fetchAllRolesService = createApiThunk<PagedData<RoleModel>, AllRolesRequest>(
  "roles/fetchAll",
  fetchAdminRoles,
);

/** Creates a new role. */
export const createRoleService = createApiThunk<RoleModel, RolePayload>(
  "roles/create",
  createAdminRole,
);

/** Updates a role by ID. */
export const updateRoleService = createApiThunk<RoleModel, UpdateRoleParams>(
  "roles/update",
  async ({ roleId, roleData }) =>
    updateAdminRole(roleId, roleData),
);

/** Deletes a role by ID. */
export const deleteRoleService = createApiThunk<RoleModel, string>(
  "roles/delete",
  deleteAdminRole,
);

export const ROLE_DEFAULT_FILTERS: RoleFilters = {
  search: "",
  pageNo: 1,
  pageSize: 15,
};

const rolesSlice = createCrudSlice<RoleModel, RoleFilters>({
  name: "roles",
  initialFilters: ROLE_DEFAULT_FILTERS,
  thunks: {
    fetchAll: fetchAllRolesService,
    create: createRoleService,
    update: updateRoleService,
    remove: deleteRoleService,
  },
});

export const {
  setSearchFilter, setPageNo, setPageSize, setFilters, hydrateFilters,
  clearError, clearSelected, resetFilters, resetState,
} = rolesSlice.actions;

export const rolesSelectors = createCrudSelectors<RoleModel, RoleFilters>("roles");

export const {
  selectError, selectFilters, selectIsLoading, selectIsFetchingDetail,
  selectOperations, selectPagination,
} = rolesSelectors;

/** Returns role state and the Redux dispatch function. */
export const useRolesState = createCrudStateHook(rolesSelectors);

export default rolesSlice.reducer;
