import { createApi, fakeBaseQuery } from "@reduxjs/toolkit/query/react";

import { type Category, fetchAdminCategoryById } from "@/features/categories";
import { type Group, fetchAdminGroupById } from "@/features/groups";
import { type Movie, fetchAdminMovieById } from "@/features/movies";
import { type MovieComment, fetchAdminCommentById } from "@/features/comments";
import { type MovieType, fetchAdminMovieTypeById } from "@/features/movie-types";
import { getErrorMessage } from "@/lib/errors";
import { fetchAdminRoleById } from "@/features/roles";
import { fetchAdminProviderById, type Provider } from "@/features/providers";

import type { RoleModel } from "./users/hooks/use-roles";

function detail<T>(load: (id: string, signal?: AbortSignal) => Promise<T>) {
  return async (id: string, { signal }: { signal: AbortSignal }) => {
    try {
      return { data: await load(id, signal) };
    } catch (error) {
      return { error: { message: getErrorMessage(error) } };
    }
  };
}

export const resourceDetailsApi = createApi({
  reducerPath: "resourceDetailsApi",
  baseQuery: fakeBaseQuery<{ message: string }>(),
  tagTypes: ["ResourceDetail"],
  endpoints: (builder) => ({
    getCommentById: builder.query<MovieComment, string>({
      queryFn: detail(fetchAdminCommentById),
      providesTags: ["ResourceDetail"],
    }),
    getRoleById: builder.query<RoleModel, string>({
      queryFn: detail(fetchAdminRoleById),
      providesTags: ["ResourceDetail"],
    }),
    getMovieById: builder.query<Movie, string>({
      queryFn: detail(fetchAdminMovieById),
      providesTags: ["ResourceDetail"],
    }),
    getCategoryById: builder.query<Category, string>({
      queryFn: detail(fetchAdminCategoryById),
      providesTags: ["ResourceDetail"],
    }),
    getMovieTypeById: builder.query<MovieType, string>({
      queryFn: detail(fetchAdminMovieTypeById),
      providesTags: ["ResourceDetail"],
    }),
    getGroupById: builder.query<Group, string>({
      queryFn: detail(fetchAdminGroupById),
      providesTags: ["ResourceDetail"],
    }),
    getProviderById: builder.query<Provider, string>({
      queryFn: detail(fetchAdminProviderById),
      providesTags: ["ResourceDetail"],
    }),
  }),
});

export const {
  useGetCommentByIdQuery,
  useGetRoleByIdQuery,
  useGetMovieByIdQuery,
  useGetCategoryByIdQuery,
  useGetMovieTypeByIdQuery,
  useGetGroupByIdQuery,
  useGetProviderByIdQuery,
} = resourceDetailsApi;
