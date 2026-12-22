import type { BaseGetAllRequest } from "@/utils/common/get-all-request";
import type { Classification } from "../shared/classification";

export type MovieType = Classification;

export interface MovieTypeFilters {
  search: string;
  pageNo: number;
  pageSize: number;
}

export type AllMovieTypesRequest = BaseGetAllRequest;

export type MovieTypeRequest = Pick<MovieType, "name"> &
  Partial<Pick<MovieType, "name_km" | "description" | "sort_order" | "status">>;

export interface UpdateMovieTypeParams {
  movieTypeId: string;
  movieTypeData: MovieTypeRequest;
}
