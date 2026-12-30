"use client";

/* Hooks onto the workspace slice. */
import { useCallback, useEffect, useMemo } from "react";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { loadWorkspace, createSaver } from "./persist";
import { DEFAULT_LAYOUT, workspaceActions, type ToolLayoutPrefs, type WorkspaceState } from "./workspace-slice";

type RootWithWorkspace = { workspace: WorkspaceState };
const selectWorkspace = (s: unknown) => (s as RootWithWorkspace).workspace;

const save = createSaver();
let hydrating = false;

/** Loads saved preferences once and writes every later change back (debounced). Mount it once per workspace. */
export function useWorkspaceStorage(): WorkspaceState {
  const dispatch = useAppDispatch();
  const state = useAppSelector(selectWorkspace);
  useEffect(() => {
    if (state.hydrated || hydrating) return;
    hydrating = true;
    dispatch(workspaceActions.hydrate(loadWorkspace()));
    hydrating = false;
  }, [dispatch, state.hydrated]);
  useEffect(() => {
    if (state.hydrated) save(state);
  }, [state]);
  return state;
}

/** Reads and updates the saved layout of one tool. */
export function useToolLayout(slug: string): [ToolLayoutPrefs, (patch: Partial<ToolLayoutPrefs>) => void] {
  const dispatch = useAppDispatch();
  const saved = useAppSelector((s) => selectWorkspace(s).layouts[slug]);
  const layout = useMemo(() => ({ ...DEFAULT_LAYOUT, ...saved }), [saved]);
  const update = useCallback((patch: Partial<ToolLayoutPrefs>) => dispatch(workspaceActions.setLayout({ slug, patch })), [dispatch, slug]);
  return [layout, update];
}
