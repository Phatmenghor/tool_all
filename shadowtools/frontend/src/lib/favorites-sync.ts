/** Helpers for favorites sync. */
import type { UnknownAction } from "@reduxjs/toolkit";
import {
  optimisticAddFavorite,
  optimisticRemoveFavorite,
  reconcileFavorite,
} from "@/features/auth/account/store/slice/account-slice";
import { getErrorMessage } from "@/lib/errors";
import type { ToolSummary } from "@/features/catalogs";
import { axiosClientWithAuth } from "@/utils/axios";

export const FAVORITE_DEBOUNCE_MS = 400;

interface PendingEntry {
  timer: ReturnType<typeof setTimeout>;
  baselineSaved: boolean;
  previousTool: ToolSummary | null;
  desiredSaved: boolean;
}

const pending = new Map<string, PendingEntry>();

export function resetFavoritesSyncForTests() {
  for (const entry of pending.values()) {
    clearTimeout(entry.timer);
  }
  pending.clear();
}

export interface ToggleFavoriteArgs {
  dispatch: (action: UnknownAction) => unknown;
  favorites: ToolSummary[];
  tool: ToolSummary;
  onError?: (message: string) => void;
}

/**
 * Optimistically updates Redux favorites at 0ms and debounces the background API write (400ms).
 * If the user toggles on -> off (or off -> on) within the debounce window, zero API requests are fired.
 * Rolls back only that tool on server/network failure.
 */
export function toggleFavoriteOptimistic({
  dispatch,
  favorites,
  tool,
  onError,
}: ToggleFavoriteArgs): { nextSaved: boolean } {
  const currentlySaved = favorites.some((t) => t.id === tool.id);
  const nextSaved = !currentlySaved;

  if (nextSaved) {
    dispatch(optimisticAddFavorite(tool));
  } else {
    dispatch(optimisticRemoveFavorite(tool.id));
  }

  const existing = pending.get(tool.id);
  const baselineSaved = existing ? existing.baselineSaved : currentlySaved;
  const previousTool = existing ? existing.previousTool : favorites.find((t) => t.id === tool.id) ?? null;

  if (existing) {
    clearTimeout(existing.timer);
  }

  const timer = setTimeout(async () => {
    const entry = pending.get(tool.id);
    pending.delete(tool.id);
    if (!entry) return;

    if (entry.desiredSaved === entry.baselineSaved) {
      return;
    }

    try {
      if (entry.desiredSaved) {
        const res = await axiosClientWithAuth.put<{ data?: ToolSummary }>(`/api/v1/account/favorites/${tool.id}`);
        if (res.data?.data && typeof res.data.data === "object") {
          dispatch(reconcileFavorite(res.data.data));
        }
      } else {
        await axiosClientWithAuth.delete(`/api/v1/account/favorites/${tool.id}`);
      }
    } catch (err) {
      if (entry.baselineSaved && entry.previousTool) {
        dispatch(optimisticAddFavorite(entry.previousTool));
      } else if (!entry.baselineSaved) {
        dispatch(optimisticRemoveFavorite(tool.id));
      }
      onError?.(getErrorMessage(err));
    }
  }, FAVORITE_DEBOUNCE_MS);

  pending.set(tool.id, {
    timer,
    baselineSaved,
    previousTool,
    desiredSaved: nextSaved,
  });

  return { nextSaved };
}
