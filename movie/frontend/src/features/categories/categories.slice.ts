import {
  fetchAdminCategories,
  fetchAdminCategoryById,
  createAdminCategory,
  updateAdminCategory,
  deleteAdminCategory,
} from "./categories.service";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import {
  createCrudSelectors,
  createCrudSlice,
  createCrudStateHook,
  type PagedData,
} from "@/redux/store/crud-factory";
import type {
  Category,
  CategoryFilters,
  AllCategoriesRequest,
  CategoryRequest,
  UpdateCategoryParams,
} from "./categories.model";

/** Loads a page of categories into the admin list. */
export const fetchAllCategoriesService = createApiThunk<PagedData<Category>, AllCategoriesRequest>(
  "categories/fetchAll",
  fetchAdminCategories,
);

/** Loads the selected category into the detail state. */
export const fetchCategoryByIdService = createApiThunk<Category, string>(
  "categories/fetchById",
  fetchAdminCategoryById,
);

/** Creates a new category. */
export const createCategoryService = createApiThunk<Category, CategoryRequest>(
  "categories/create",
  createAdminCategory,
);

/** Updates a category by ID. */
export const updateCategoryService = createApiThunk<Category, UpdateCategoryParams>(
  "categories/update",
  async ({ categoryId, categoryData }) =>
    updateAdminCategory(categoryId, categoryData),
);

/** Deletes a category by ID. */
export const deleteCategoryService = createApiThunk<Category, string>(
  "categories/delete",
  deleteAdminCategory,
);

export const CATEGORY_DEFAULT_FILTERS: CategoryFilters = {
  search: "",
  pageNo: 1,
  pageSize: 15,
};

const categoriesSlice = createCrudSlice<Category, CategoryFilters>({
  name: "categories",
  initialFilters: CATEGORY_DEFAULT_FILTERS,
  thunks: {
    fetchAll: fetchAllCategoriesService,
    fetchById: fetchCategoryByIdService,
    create: createCategoryService,
    update: updateCategoryService,
    remove: deleteCategoryService,
  },
});

export const {
  setSearchFilter, setPageNo, setPageSize, setFilters, hydrateFilters,
  clearError, clearSelected, resetFilters, resetState,
} = categoriesSlice.actions;

export const categoriesSelectors = createCrudSelectors<Category, CategoryFilters>("categories");

export const {
  selectError, selectFilters, selectIsLoading, selectIsFetchingDetail,
  selectOperations, selectPagination,
} = categoriesSelectors;

/** Returns category state and the Redux dispatch function. */
export const useCategoriesState = createCrudStateHook(categoriesSelectors);

const categoriesReducer = categoriesSlice.reducer;

export default categoriesReducer;
