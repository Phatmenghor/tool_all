import { fetchAdminComments, fetchAdminCommentById, deleteAdminComment } from "./comments.service";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type { PagedData } from "@/redux/store/crud-factory";
import type { MovieComment, AllCommentsRequest, CommentFilters } from "./comments.model";
import {
  createCrudSlice,
  createCrudSelectors,
  createCrudStateHook,
} from "@/redux/store/crud-factory";

/** Loads a page of comments into the admin list. */
export const fetchAllCommentsService = createApiThunk<PagedData<MovieComment>, AllCommentsRequest>(
  "comments/fetchAll",
  fetchAdminComments,
);

/** Loads the selected comment into the detail state. */
export const fetchCommentByIdService = createApiThunk<MovieComment, string>(
  "comments/fetchById",
  fetchAdminCommentById,
);

/** Deletes a comment by ID. */
export const deleteCommentService = createApiThunk<MovieComment, string>(
  "comments/delete",
  deleteAdminComment,
);

export const COMMENT_DEFAULT_FILTERS: CommentFilters = {
  search: "",
  pageNo: 1,
  pageSize: 15,
};

const commentsSlice = createCrudSlice<MovieComment, CommentFilters>({
  name: "comments",
  initialFilters: COMMENT_DEFAULT_FILTERS,
  thunks: {
    fetchAll: fetchAllCommentsService,
    fetchById: fetchCommentByIdService,
    remove: deleteCommentService,
  },
});

export const {
  setSearchFilter, setPageNo, setPageSize, setFilters, hydrateFilters,
  clearError, clearSelected, resetFilters, resetState,
} = commentsSlice.actions;

export const commentsSelectors = createCrudSelectors<MovieComment, CommentFilters>("comments");

export const {
  selectError, selectFilters, selectIsLoading, selectIsFetchingDetail,
  selectOperations, selectPagination,
} = commentsSelectors;

/** Returns comment state and the Redux dispatch function. */
export const useCommentsState = createCrudStateHook(commentsSelectors);

export default commentsSlice.reducer;
