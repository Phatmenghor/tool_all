/* Dropdown options kept in the list cache, so coming back to a screen does not ask the server again. */
"use client";

import { useContext, useMemo } from "react";
import { ReactReduxContext } from "react-redux";
import { listCacheActions } from "@/redux/store/list-cache-slice";

/** `endpoint` decides which writes drop the entry. Without a Redux provider nothing is cached. */
export function useOptionCache<T>(endpoint: string) {
  const store = useContext(ReactReduxContext)?.store;
  return useMemo(() => {
    const keyOf = (variant: string) => JSON.stringify([endpoint, "options", variant]);
    return {
      read: (variant = ""): T | undefined => store?.getState().listCache?.pages[keyOf(variant)]?.data as T | undefined,
      write: (data: T, variant = "") => void store?.dispatch(listCacheActions.storePage({ key: keyOf(variant), data })),
    };
  }, [store, endpoint]);
}
