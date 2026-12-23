"use client";

/* Hook that lazy-loads a tool's browser engine. */
import { useEffect, useState } from "react";
import { loadClientTool } from "@/tools/registry";
import type { ClientTool } from "@/tools/types";

/** Loads a tool's browser engine (code-split per tool). */
export function useClientEngine(engineCode: string): { engine: ClientTool | null; error: string | null } {
  const [state, setState] = useState<{ code: string; engine: ClientTool | null; error: string | null }>({
    code: engineCode,
    engine: null,
    error: null,
  });
  useEffect(() => {
    let cancelled = false;
    loadClientTool(engineCode)
      .then((mod) => {
        if (cancelled) return;
        setState({ code: engineCode, engine: mod, error: mod ? null : "Client tool engine is not registered in this build." });
      })
      .catch(() => !cancelled && setState({ code: engineCode, engine: null, error: "Failed to load client tool engine." }));
    return () => {
      cancelled = true;
    };
  }, [engineCode]);
  // Never hand out the previous tool's engine for a new code.
  return state.code === engineCode ? { engine: state.engine, error: state.error } : { engine: null, error: null };
}
