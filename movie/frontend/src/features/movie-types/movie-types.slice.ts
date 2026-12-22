import {
  fetchAdminMovieTypes,
  fetchAdminMovieTypeById,
  createAdminMovieType,
  updateAdminMovieType,
  deleteAdminMovieType,
} from "./movie-types.service";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import {
  createCrudSelectors,
  createCrudSlice,
  createCrudStateHook,
  type PagedData,
} from "@/redux/store/crud-factory";
import type {
  MovieType,
  MovieTypeFilters,
  AllMovieTypesRequest,
  MovieTypeRequest,
  UpdateMovieTypeParams,
} from "./movie-types.model";

/** Loads a page of movie types into the admin list. */
export const fetchAllMovieTypesService = createApiThunk<PagedData<MovieType>, AllMovieTypesRequest>(
  "movieTypes/fetchAll",
  fetchAdminMovieTypes,
);

/** Loads the selected movie type into the detail state. */
export const fetchMovieTypeByIdService = createApiThunk<MovieType, string>(
  "movieTypes/fetchById",
  fetchAdminMovieTypeById,
);

/** Creates a new movie type. */
export const createMovieTypeService = createApiThunk<MovieType, MovieTypeRequest>(
  "movieTypes/create",
  createAdminMovieType,
);

/** Updates a movie type by ID. */
export const updateMovieTypeService = createApiThunk<MovieType, UpdateMovieTypeParams>(
  "movieTypes/update",
  async ({ movieTypeId, movieTypeData }) =>
    updateAdminMovieType(movieTypeId, movieTypeData),
);

/** Deletes a movie type by ID. */
export const deleteMovieTypeService = createApiThunk<MovieType, string>(
  "movieTypes/delete",
  deleteAdminMovieType,
);

export const MOVIE_TYPE_DEFAULT_FILTERS: MovieTypeFilters = {
  search: "",
  pageNo: 1,
  pageSize: 15,
};

const movieTypesSlice = createCrudSlice<MovieType, MovieTypeFilters>({
  name: "movieTypes",
  initialFilters: MOVIE_TYPE_DEFAULT_FILTERS,
  thunks: {
    fetchAll: fetchAllMovieTypesService,
    fetchById: fetchMovieTypeByIdService,
    create: createMovieTypeService,
    update: updateMovieTypeService,
    remove: deleteMovieTypeService,
  },
});

export const {
  setSearchFilter, setPageNo, setPageSize, setFilters, hydrateFilters,
  clearError, clearSelected, resetFilters, resetState,
} = movieTypesSlice.actions;

export const movieTypesSelectors = createCrudSelectors<MovieType, MovieTypeFilters>("movieTypes");

export const {
  selectError, selectFilters, selectIsLoading, selectIsFetchingDetail,
  selectOperations, selectPagination,
} = movieTypesSelectors;

/** Returns movie type state and the Redux dispatch function. */
export const useMovieTypesState = createCrudStateHook(movieTypesSelectors);

const movieTypesReducer = movieTypesSlice.reducer;

export default movieTypesReducer;
