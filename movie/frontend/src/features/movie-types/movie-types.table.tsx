import { classificationTableColumns } from "../shared/classification";
import type { MovieType } from "./movie-types.model";

/** Builds columns and row actions for the movie types table. */
export const movieTypesTableColumns = classificationTableColumns<MovieType>;
