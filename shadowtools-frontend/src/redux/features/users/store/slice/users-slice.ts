/**
 * User Management - Redux Slice (built with the shared CRUD factory)
 */
import { createCrudSlice } from "@/redux/store/crud-factory";
import { AdminUserResponseModel } from "../models/response/users-response";
import { UserFilters } from "../models/type/users-type";
import {
  createUserService,
  deleteUserService,
  fetchAllUsersService,
  fetchUserByIdService,
  updateUserService,
} from "../thunks/users-thunks";

const usersSlice = createCrudSlice<AdminUserResponseModel, UserFilters>({
  name: "users",
  initialFilters: { search: "", pageNo: 1, role: "ALL", status: "ALL", authProvider: "ALL" },
  thunks: {
    fetchAll: fetchAllUsersService,
    fetchById: fetchUserByIdService,
    create: createUserService,
    update: updateUserService,
    remove: deleteUserService,
  },
});

export const { setSearchFilter, setPageNo, setFilters, clearError, clearSelected, resetFilters, resetState } =
  usersSlice.actions;
export default usersSlice.reducer;
