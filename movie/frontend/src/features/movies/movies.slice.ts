import { fetchAdminMovies, fetchAdminMovieById, createAdminMovie, updateAdminMovie, deleteAdminMovie } from "./movies.service";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import { createCrudSelectors, createCrudSlice, createCrudStateHook, type PagedData } from "@/redux/store/crud-factory";
import type { Movie, MovieFilters, AllMoviesRequest, MovieRequest, UpdateMovieParams } from "./movies.model";

export const fetchAllMoviesService = createApiThunk<PagedData<Movie>, AllMoviesRequest>(
  "movies/fetchAll",
  async ({ categoryId, movieTypeId, groupId, ...params }) =>
    fetchAdminMovies({
      ...params,
      categoryId: categoryId === "ALL" ? undefined : categoryId,
      movieTypeId: movieTypeId === "ALL" ? undefined : movieTypeId,
      groupId: groupId === "ALL" ? undefined : groupId,
    }),
);

export const fetchMovieByIdService = createApiThunk<Movie, string>(
  "movies/fetchById",
  fetchAdminMovieById,
);

export const createMovieService = createApiThunk<Movie, MovieRequest>(
  "movies/create",
  createAdminMovie,
);

export const updateMovieService = createApiThunk<Movie, UpdateMovieParams>(
  "movies/update",
  async ({ movieId, movieData }) =>
    updateAdminMovie(movieId, movieData),
);

export const deleteMovieService = createApiThunk<Movie, string>(
  "movies/delete",
  deleteAdminMovie,
);

export const MOVIE_DEFAULT_FILTERS: MovieFilters = {
  search: "",
  pageNo: 1,
  pageSize: 15,
  categoryId: "ALL",
  movieTypeId: "ALL",
  groupId: "ALL",
};

const moviesSlice = createCrudSlice<Movie, MovieFilters>({
  name: "movies",
  initialFilters: MOVIE_DEFAULT_FILTERS,
  thunks: {
    fetchAll: fetchAllMoviesService,
    fetchById: fetchMovieByIdService,
    create: createMovieService,
    update: updateMovieService,
    remove: deleteMovieService,
  },
});

export const {
  setSearchFilter, setPageNo, setPageSize, setFilters, hydrateFilters,
  clearError, clearSelected, resetFilters, resetState,
} = moviesSlice.actions;
export const moviesSelectors = createCrudSelectors<Movie, MovieFilters>("movies");
export const {
  selectError, selectFilters, selectIsLoading, selectIsFetchingDetail,
  selectOperations, selectPagination,
} = moviesSelectors;

export const useMoviesState = createCrudStateHook(moviesSelectors);

const moviesReducer = moviesSlice.reducer;
export default moviesReducer;
