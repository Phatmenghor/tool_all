/**
 * A tiny signal for "the server data changed": the axios client fires it after every successful write
 * (create / update / delete / save), and the Redux store listens to it to drop cached table pages.
 * It lives on its own so axios and the store never import each other.
 */
/** The kinds of data the admin lists and dropdowns show. */
export type DataScope = "tools" | "users" | "roles" | "categories" | "tree" | "feedback" | "tool-usage" | "settings";

/** `null`: anything may have changed. */
type Listener = (scopes: DataScope[] | null) => void;
const listeners = new Set<Listener>();
/** Shared through localStorage, so a write made in another tab counts too. */
const CHANGED_AT_KEY = "st-data-changed-at";
const changedAt: Record<string, number> = {};

const keyOf = (scope?: DataScope) => (scope ? `${CHANGED_AT_KEY}:${scope}` : CHANGED_AT_KEY);
const readAt = (key: string) => {
  try {
    return Math.max(changedAt[key] ?? 0, Number(window.localStorage.getItem(key)) || 0);
  } catch {
    return changedAt[key] ?? 0;
  }
};

/** When this browser last changed the data of `scope` (0: never). */
export function lastDataChangeAt(scope?: DataScope): number {
  return Math.max(readAt(keyOf()), scope ? readAt(keyOf(scope)) : 0);
}

export function onDataChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(scopes: DataScope[] | null) {
  listeners.forEach((fn) => {
    try {
      fn(scopes);
    } catch {
      /* a listener must never break a request */
    }
  });
}

/**
 * Which lists a write leaves out of date, beyond what the screen that made it patches itself: the tools and users tables
 * update their own rows in Redux, and the other tables store their patched page again. `null`: unknown write, so all.
 */
export function staleScopes(url: string | undefined): DataScope[] | null {
  const path = (url ?? "").split("?")[0];
  if (/\/admin\/tools\/[^/]+\/(test-status|sections|faqs)(\/|$)/.test(path)) return [];
  if (/\/admin\/tools\/[^/]+\/translations$/.test(path)) return ["tools"];
  if (/\/admin\/tools\/[^/]+$/.test(path)) return ["categories"]; // tool counts
  if (/\/admin\/categories\/tools\//.test(path)) return ["tools", "categories", "tree"];
  if (/\/admin\/categories\//.test(path)) return ["categories", "tools", "tree"];
  if (/\/admin\/users\/[^/]+\/reset-password$/.test(path)) return [];
  if (/\/admin\/users(\/[^/]+)?$/.test(path)) return ["roles"];
  if (/\/users\/profile$/.test(path)) return ["users"];
  if (/\/admin\/roles(\/|$)/.test(path)) return ["roles", "users"];
  if (/\/(admin|public)\/feedback(\/|$)/.test(path)) return ["feedback"];
  if (/\/admin\/tool-usage\//.test(path)) return ["tool-usage"];
  if (/\/admin\/settings(\/|$)/.test(path)) return ["settings"];
  if (/\/(favorites|change-password)(\/|$)/.test(path)) return [];
  return null;
}

/** Call after a successful write; without a url everything counts as changed. */
export function notifyDataChanged(url?: string): void {
  const scopes = url === undefined ? null : staleScopes(url);
  for (const key of scopes ? scopes.map(keyOf) : [keyOf()]) {
    changedAt[key] = Date.now();
    try {
      window.localStorage.setItem(key, String(changedAt[key]));
    } catch {
      /* privacy mode or no window: the in-memory time still covers this tab */
    }
  }
  // nothing listed changed: cached tables and dropdowns stay
  if (!scopes || scopes.length) emit(scopes);
}

// a write made in another tab was patched there, not here: this tab's rows can no longer be trusted
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key?.startsWith(CHANGED_AT_KEY)) emit(null);
  });
}

/** True for a request that changes data: any write that is not a list / search query or a sign-in call. */
export function isDataWrite(method: string | undefined, url: string | undefined): boolean {
  const m = (method ?? "get").toLowerCase();
  if (m === "get" || m === "head" || m === "options") return false;
  const path = (url ?? "").split("?")[0];
  if (/\/(all|search|list|get|tree|stats|export|popular|trending)$/.test(path)) return false; // paged list queries are POSTs
  if (/\/auth\/(login|refresh|google|register|logout)/.test(path)) return false;
  if (/\/public\/(jobs|tool-usage)/.test(path)) return false; // running a tool changes no admin list
  return true;
}
