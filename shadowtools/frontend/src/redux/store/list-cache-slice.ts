/**
 * Remembers what every table last loaded, so leaving a table (open a detail / preview page) and coming back shows the
 * same rows at once with no new request. Entries are dropped only by a write that leaves them out of date
 * (see lib/data-change) and on sign-in / sign-out; the reload button and a browser refresh always ask the server.
 *  - `pages`: whole responses for tables that keep rows outside a feature slice (useServerList) and for dropdowns,
 *    by request key `[endpoint, ...]`.
 *  - `lastKeys`: the last request each Redux-backed table sent (useCrudListPage); its rows already live in its slice.
 *  - `views`: the last page / search / filters of each table (kept across invalidation: it is UI state, not data).
 */
import { createSlice, isAnyOf, type PayloadAction } from "@reduxjs/toolkit";
import { logout, resetAuthState } from "@/features/auth/store/slice/auth-slice";
import { googleLoginService, loginService, logoutService } from "@/features/auth/store/thunks/auth-thunks";
import type { DataScope } from "@/lib/data-change";

interface CachedPage {
  data: unknown;
  at: number;
}

interface ListCacheState {
  pages: Record<string, CachedPage>;
  /** By list id, which is the table's scope ("tools", "users"). */
  lastKeys: Record<string, string>;
  /** The last view (page, search, filters, sort) of each table, restored when it is opened again without ?q=. */
  views: Record<string, Record<string, unknown>>;
}

const initialState: ListCacheState = { pages: {}, lastKeys: {}, views: {} };
const MAX_PAGES = 40;

/** The scope named by a page key's endpoint. */
const scopeOfPage = (key: string) => /\/admin\/(tools|users|roles|categories|feedback|tool-usage|settings)\b/.exec(key)?.[1];

const listCacheSlice = createSlice({
  name: "listCache",
  initialState,
  reducers: {
    storePage(state, action: PayloadAction<{ key: string; data: unknown }>) {
      state.pages[action.payload.key] = { data: action.payload.data, at: Date.now() };
      const keys = Object.keys(state.pages);
      if (keys.length > MAX_PAGES) {
        keys
          .sort((a, b) => state.pages[a].at - state.pages[b].at)
          .slice(0, keys.length - MAX_PAGES)
          .forEach((k) => delete state.pages[k]);
      }
    },
    storeLastKey(state, action: PayloadAction<{ list: string; key: string }>) {
      state.lastKeys[action.payload.list] = action.payload.key;
    },
    /** A failed request is sent again when the table is next opened. */
    dropLastKey(state, action: PayloadAction<string>) {
      delete state.lastKeys[action.payload];
    },
    storeView(state, action: PayloadAction<{ list: string; view: Record<string, unknown> }>) {
      state.views[action.payload.list] = action.payload.view;
    },
    invalidateAll(state) {
      state.pages = {};
      state.lastKeys = {};
    },
    /** Drops what a write left out of date; `null` drops everything. Unrecognized keys are dropped too. */
    invalidate(state, action: PayloadAction<DataScope[] | null>) {
      const scopes: string[] | null = action.payload;
      const stale = (scope: string | undefined) => !scopes || !scope || scopes.includes(scope);
      for (const key of Object.keys(state.pages)) if (stale(scopeOfPage(key))) delete state.pages[key];
      for (const list of Object.keys(state.lastKeys)) if (stale(list)) delete state.lastKeys[list];
    },
  },
  // another user must never see these rows
  extraReducers: (b) => {
    b.addMatcher(
      isAnyOf(
        logout,
        resetAuthState,
        logoutService.fulfilled,
        logoutService.rejected,
        loginService.fulfilled,
        googleLoginService.fulfilled,
      ),
      () => initialState,
    );
  },
});

export const listCacheActions = listCacheSlice.actions;
export default listCacheSlice.reducer;
