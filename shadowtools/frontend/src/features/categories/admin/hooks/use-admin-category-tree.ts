/* Loads the admin category tree into the store only when the loaded one can no longer be trusted. */
"use client";

import { useEffect } from "react";
import { lastDataChangeAt } from "@/lib/data-change";
import { useAppDispatch, type AppDispatch, type RootState } from "@/redux/store";
import { isFresh } from "@/redux/store/list-cache-slice";
import { getUserInfo } from "@/utils/local-storage/userInfo";
import { fetchAdminCategoryTreeService } from "../store/thunks/admin-thunks";

/**
 * Reuses the tree (or the request already running) unless it is older than the list cache TTL, belongs to another
 * user, or any data was written since it was requested. A failed load is requested again.
 */
export const loadAdminCategoryTree = () => (dispatch: AppDispatch, getState: () => RootState) => {
  const owner = getUserInfo()?.user?.id ?? "";
  const last = getState().admin.treeRequest;
  if (last && last.owner === owner && isFresh(last.at) && lastDataChangeAt() < last.at) return;
  void dispatch(fetchAdminCategoryTreeService(owner));
};

/** Read the tree from `state.admin.tree`. */
export function useAdminCategoryTree(enabled = true): void {
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (enabled) dispatch(loadAdminCategoryTree());
  }, [enabled, dispatch]);
}
