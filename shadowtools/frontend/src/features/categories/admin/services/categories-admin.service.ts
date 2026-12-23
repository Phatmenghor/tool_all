/* Admin categories API (body-based POST): tree, CRUD, reorder, move and tool placement / links. */
import { axiosClientWithAuth } from "@/utils/axios";
import { API_ENDPOINTS } from "@/constants/api/endpoints";
import type { CategoryNode, CategorySummary, ToolSummary } from "@/features/categories";
import type { CategoryDetail, CategoryPayload, ToolLinks, ToolPlacementBody } from "../store/models/category-payload";

const A = API_ENDPOINTS.ADMIN;
const post = async <T>(url: string, body: unknown): Promise<T> => (await axiosClientWithAuth.post(url, body)).data.data;

/** The whole tree with every status, empty nodes included. */
export const fetchAdminCategoryTree = () => post<CategoryNode[]>(A.CATEGORIES_TREE, {});

/** One node with its EN / KH texts. */
export const fetchAdminCategory = (id: string) => post<CategoryDetail>(A.CATEGORIES_GET, { id });

/** Creates a node (a category when `parentId` is empty). */
export const createCategory = (payload: CategoryPayload) => post<CategorySummary>(A.CATEGORIES_CREATE, payload);

/** Updates the supplied fields of a node. */
export const updateCategory = (id: string, payload: Partial<CategoryPayload>) =>
  post<CategorySummary>(A.CATEGORIES_UPDATE, { id, ...payload });

/** Soft-deletes an empty node (409 CATEGORY_NOT_EMPTY otherwise). */
export const deleteCategory = async (id: string): Promise<void> => {
  await post(A.CATEGORIES_DELETE, { id });
};

/** Sets the order of the siblings of `parentId` (all categories when absent); `ids` must be exactly those siblings. */
export const reorderCategories = (ids: string[], parentId?: string | null) =>
  post<CategorySummary[]>(A.CATEGORIES_REORDER, { parentId: parentId ?? undefined, ids });

/** Re-parents a node (and its subtree), optionally at a 1-based position. */
export const moveCategory = (id: string, newParentId: string | null, position?: number) =>
  post<CategorySummary>(A.CATEGORIES_MOVE, { id, newParentId: newParentId ?? undefined, position });

/** Sets the primary subcategory (and group) of a tool. */
export const moveToolPlacement = (body: ToolPlacementBody) => post<ToolSummary>(A.CATEGORY_TOOLS_MOVE, body);

/** Links a tool into one more node. */
export const linkTool = (toolId: string, nodeId: string) => post<ToolLinks>(A.CATEGORY_TOOLS_LINK, { toolId, nodeId });

/** Removes a link. */
export const unlinkTool = (toolId: string, nodeId: string) => post<ToolLinks>(A.CATEGORY_TOOLS_UNLINK, { toolId, nodeId });
