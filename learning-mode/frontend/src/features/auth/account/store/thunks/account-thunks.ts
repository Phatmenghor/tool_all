/* Account feature: Redux thunks over the favorites service (saved tools). */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type { ToolSummary } from "@/features/categories";
import { addFavorite, fetchFavorites, removeFavorite } from "@/features/categories/services/favorites.service";

export const fetchFavoriteIdsService = createApiThunk<ToolSummary[], void>("account/favorites", () => fetchFavorites(), {
  logError: false,
});

export const addFavoriteToolService = createApiThunk<ToolSummary | undefined, string>("account/addFavorite", addFavorite);

export const removeFavoriteToolService = createApiThunk<string, string>("account/removeFavorite", async (toolId) => {
  await removeFavorite(toolId);
  return toolId;
});
