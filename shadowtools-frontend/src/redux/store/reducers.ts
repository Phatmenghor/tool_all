/**
 * Store Reducers Configuration. Add new feature reducers here.
 */
import authReducer from "../features/auth/store/slice/auth-slice";
import usersReducer from "../features/users/store/slice/users-slice";
import auditReducer from "../features/audit/store/slice/audit-slice";
import accountReducer from "../features/account/store/slice/account-slice";
import adminReducer from "../features/admin/store/slice/admin-slice";
import feedbackReducer from "../features/feedback/store/slice/feedback-slice";
import { adminToolsReducer } from "../features/tooladmin/store/slice/tooladmin-slices";
import listCacheReducer from "./list-cache-slice";

export const reducers = {
  auth: authReducer,
  users: usersReducer,
  audit: auditReducer,
  account: accountReducer,
  admin: adminReducer,
  feedback: feedbackReducer,
  adminTools: adminToolsReducer,
  listCache: listCacheReducer,
};
