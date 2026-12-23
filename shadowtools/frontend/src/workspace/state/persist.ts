/* Reads and writes the workspace slice in localStorage. Safe on the server and when storage is blocked. */
import type { WorkspaceState } from "./workspace-slice";

export const WORKSPACE_STORAGE_KEY = "st.workspace.v1";

type Persisted = Pick<WorkspaceState, "remember" | "options" | "layouts" | "recent" | "history">;

/** Reads the saved workspace state from this device. */
export function loadWorkspace(): Partial<Persisted> | null {
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<Persisted>;
    if (!data || typeof data !== "object") return null;
    return { ...data, layouts: withoutFocus(data.layouts) };
  } catch {
    return null;
  }
}

/** Focus mode is a moment, not a preference: a page never opens already full screen. */
function withoutFocus(layouts: Persisted["layouts"] | undefined): Persisted["layouts"] {
  const out: Persisted["layouts"] = {};
  for (const [slug, l] of Object.entries(layouts ?? {})) out[slug] = { ...l, focus: false };
  return out;
}

/** Saves the workspace state on this device. */
export function saveWorkspace(state: WorkspaceState): void {
  try {
    const { remember, options, layouts, recent, history } = state;
    window.localStorage.setItem(
      WORKSPACE_STORAGE_KEY,
      JSON.stringify({ remember, options, layouts: withoutFocus(layouts), recent, history } satisfies Persisted),
    );
  } catch {
    /* storage full or blocked: the workspace still works, it just forgets */
  }
}

/** Debounced saver: many quick changes (dragging a divider) become one write. */
export function createSaver(delayMs = 400) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (state: WorkspaceState) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => saveWorkspace(state), delayMs);
  };
}
