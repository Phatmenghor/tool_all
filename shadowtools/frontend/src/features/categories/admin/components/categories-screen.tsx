/* Admin categories: the top-level list. Each category opens its own page with its subcategories. */
"use client";

import { CategoryList } from "./category-list";

/** Admin categories page. */
export function CategoriesScreen() {
  return <CategoryList />;
}
