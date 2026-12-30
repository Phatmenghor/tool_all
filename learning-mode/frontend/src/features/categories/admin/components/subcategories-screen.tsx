/* Admin subcategories: every subcategory, filtered by its category. */
"use client";

import { CategoryList } from "./category-list";

/** Admin subcategories page. */
export function SubcategoriesScreen() {
  return <CategoryList allSubcategories />;
}
