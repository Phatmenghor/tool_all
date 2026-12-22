import type { BaseGetAllRequest } from "@/utils/common/get-all-request";
import type { Classification } from "../shared/classification";

export type Category = Classification & { image_url: string | null };

export interface CategoryFilters {
  search: string;
  pageNo: number;
  pageSize: number;
}

export type AllCategoriesRequest = BaseGetAllRequest;

export type CategoryRequest = Pick<Category, "name"> &
  Partial<Pick<Category, "name_km" | "description" | "sort_order" | "status" | "image_url">>;

export interface UpdateCategoryParams {
  categoryId: string;
  categoryData: CategoryRequest;
}
