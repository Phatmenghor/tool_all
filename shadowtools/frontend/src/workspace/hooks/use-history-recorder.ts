"use client";

/* Hook that records finished text results in the on-device history. */
import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import type { ClientToolOutput } from "@/tools/types";
import { workspaceActions, type WorkspaceState } from "../state/workspace-slice";

const SETTLE_MS = 2000;
const PREVIEW_CHARS = 120;

/** Adds a finished text result to the on-device history once it has stayed put for a moment (so live typing does not flood it). */
export function useHistoryRecorder(opts: {
  slug: string;
  name: string;
  output: ClientToolOutput | null;
  firstInput: string;
  enabled: boolean;
}): void {
  const dispatch = useAppDispatch();
  const remember = useAppSelector((s) => (s as unknown as { workspace: WorkspaceState }).workspace.remember);
  const { slug, name, output, firstInput, enabled } = opts;
  const text = output?.text;
  useEffect(() => {
    if (!enabled || !remember || !text || !text.trim()) return;
    const timer = window.setTimeout(() => {
      dispatch(
        workspaceActions.addHistory({
          id: `${slug}-${Date.now().toString(36)}`,
          slug,
          name,
          at: Date.now(),
          preview: text.replace(/\s+/g, " ").trim().slice(0, PREVIEW_CHARS),
          input: firstInput,
          size: text.length,
        }),
      );
    }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [dispatch, enabled, firstInput, name, remember, slug, text]);
}
