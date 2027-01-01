/* Admin categories API (body-based POST): tree, CRUD and tool placement / links. */
import { axiosClientWithAuth } from "@/utils/axios";
import { API_ENDPOINTS } from "@/constants/api/endpoints";
import type { CategoryNode, CategorySummary, ToolSummary } from "@/features/categories";
import type { CategoryDetail, CategoryPayload, ToolLinks, ToolPlacementBody } from "../store/models/category-payload";

const A = API_ENDPOINTS.ADMIN;
const post = async <T>(url: string, body: unknown): Promise<T> => (await axiosClientWithAuth.post(url, body)).data.data;

/** Paged list endpoint: `level: 0` for the categories, `parentId` for the children of one node, `level: 1` alone for every subcategory. */
export const CATEGORIES_LIST_ENDPOINT = A.CATEGORIES_ALL;

/** The whole tree with every status, empty nodes included. */
export const fetchAdminCategoryTree = () => post<CategoryNode[]>(A.CATEGORIES_TREE, {});

/** One node with its EN / KH texts. */
export const fetchAdminCategory = async (id: string): Promise<CategoryDetail> => {
  // the server answers { category, translations }; screens use one flat record
  const { category, translations } = await post<{ category: CategorySummary; translations?: CategoryDetail["translations"] }>(
    A.CATEGORIES_GET,
    { id },
  );
  return { ...category, translations };
};

/** Creates a node (a category when `parentId` is empty). */
export const createCategory = (payload: CategoryPayload) => post<CategorySummary>(A.CATEGORIES_CREATE, payload);

/** Updates the supplied fields of a node. */
export const updateCategory = (id: string, payload: Partial<CategoryPayload>) =>
  post<CategorySummary>(A.CATEGORIES_UPDATE, { id, ...payload });

/** Soft-deletes an empty node (409 CATEGORY_NOT_EMPTY otherwise). */
export const deleteCategory = async (id: string): Promise<void> => {
  await post(A.CATEGORIES_DELETE, { id });
};

/** Sets the primary subcategory (and group) of a tool. */
export const moveToolPlacement = (body: ToolPlacementBody) => post<ToolSummary>(A.CATEGORY_TOOLS_MOVE, body);

/** Links a tool into one more node. */
export const linkTool = (toolId: string, nodeId: string) => post<ToolLinks>(A.CATEGORY_TOOLS_LINK, { toolId, nodeId });

/** Removes a link. */
export const unlinkTool = (toolId: string, nodeId: string) => post<ToolLinks>(A.CATEGORY_TOOLS_UNLINK, { toolId, nodeId });

/** One page of categories or subcategories (the same endpoint the admin tables use), for remote pickers. */
export const fetchCategoryPage = (body: { search?: string; pageNo: number; pageSize: number; level?: number; parentId?: string }) =>
  post<{ content: CategorySummary[]; pageNo: number; totalPages: number }>(CATEGORIES_LIST_ENDPOINT, body);
