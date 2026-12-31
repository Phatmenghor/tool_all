/* Account favorites API: save and remove a favorite tool. */
import { axiosClientWithAuth } from "@/utils/axios";
import type { ToolSummary } from "@/features/categories";

const API = "/api/v1/account/favorites";

/** Saves a tool as favorite; resolves to the server's copy of the tool when it sends one. */
export async function addFavorite(toolId: string): Promise<ToolSummary | undefined> {
  const res = await axiosClientWithAuth.put<{ data?: ToolSummary }>(`${API}/${toolId}`);
  return res.data?.data && typeof res.data.data === "object" ? res.data.data : undefined;
}

/** Removes a tool from favorites. */
export async function removeFavorite(toolId: string): Promise<void> {
  await axiosClientWithAuth.delete(`${API}/${toolId}`);
}

/** The signed-in user's favorite tools. */
export async function fetchFavorites(): Promise<ToolSummary[]> {
  return (await axiosClientWithAuth.get(API)).data.data;
}
