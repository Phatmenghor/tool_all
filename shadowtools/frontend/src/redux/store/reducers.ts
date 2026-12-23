/**
 * Store Reducers Configuration. Add new feature reducers here.
 */
import authReducer from "@/features/auth/store/slice/auth-slice";
import usersReducer from "@/features/auth/users/store/slice/users-slice";
import accountReducer from "@/features/auth/account/store/slice/account-slice";
import adminReducer from "@/features/categories/admin/store/slice/admin-slice";
import feedbackReducer from "@/features/feedback/store/slice/feedback-slice";
import { adminToolsReducer } from "@/features/categories/tooladmin/store/slice/tooladmin-slices";
import toolUsageReducer from "@/features/tool-usage/store/slice/tool-usage-slice";
import freeApiReducer from "@/features/free-api/store/slice/free-api-slice";
import workspaceReducer from "@/workspace/state/workspace-slice";
import listCacheReducer from "./list-cache-slice";

export const reducers = {
  auth: authReducer,
  users: usersReducer,
  account: accountReducer,
  admin: adminReducer,
  feedback: feedbackReducer,
  adminTools: adminToolsReducer,
  toolUsage: toolUsageReducer,
  freeApi: freeApiReducer,
  workspace: workspaceReducer,
  listCache: listCacheReducer,
};
