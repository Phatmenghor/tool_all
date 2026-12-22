/**
 * Store Reducers Configuration. Add new feature reducers here.
 */
import authReducer from "../features/auth/store/slice/auth-slice";
import usersReducer from "../features/users/store/slice/users-slice";
import { moviesReducer } from "@/features/movies";
import { categoriesReducer } from "@/features/categories";
import { movieTypesReducer } from "@/features/movie-types";
import { groupsReducer } from "@/features/groups";
import { commentsReducer } from "@/features/comments";
import { rolesReducer } from "@/features/roles";
import { providersReducer } from "@/features/providers";
import { resourceDetailsApi } from "../features/resource-details-api";
import listCacheReducer from "./list-cache-slice";

export const reducers = {
  auth: authReducer,
  users: usersReducer,
  movies: moviesReducer,
  categories: categoriesReducer,
  movieTypes: movieTypesReducer,
  groups: groupsReducer,
  comments: commentsReducer,
  roles: rolesReducer,
  providers: providersReducer,
  listCache: listCacheReducer,
  [resourceDetailsApi.reducerPath]: resourceDetailsApi.reducer,
};
