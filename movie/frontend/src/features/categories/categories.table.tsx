import { classificationTableColumns } from "../shared/classification";
import type { Category } from "./categories.model";

/** Builds columns and row actions for the categories table. */
export const categoriesTableColumns = classificationTableColumns<Category>;
