"use client";

/* Hook that keeps the recent tools list up to date. */
import { useEffect } from "react";
import { useAppDispatch } from "@/redux/store";
import { workspaceActions } from "../state/workspace-slice";
import { useWorkspaceStorage } from "../state/hooks";

/** Puts the tool at the top of the visitor's recent list (this device only). */
export function useRecentTools(slug: string, name: string, enabled = true): void {
  const dispatch = useAppDispatch();
  const { hydrated } = useWorkspaceStorage();
  useEffect(() => {
    if (!enabled || !hydrated || !slug) return;
    dispatch(workspaceActions.toolOpened({ slug, name, at: Date.now() }));
  }, [dispatch, enabled, hydrated, slug, name]);
}
