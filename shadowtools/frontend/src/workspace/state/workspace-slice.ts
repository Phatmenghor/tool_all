/* Workspace state: per-tool options and layout, recent tools and a small local-only result history. Persisted in this browser only. */
import { PayloadAction, createSlice } from "@reduxjs/toolkit";

export interface ToolLayoutPrefs {
  /** Share of the width (side by side) or height (stacked) the input pane takes, in percent. */
  split: number;
  stacked: boolean;
  focus: boolean;
  /** The options column was closed with its button (it is open until then). */
  optionsHidden?: boolean;
  /** Width of the options column in px, once dragged. */
  optionsWidth?: number;
}

export type OptionPrimitive = string | number | boolean;

interface HistoryEntry {
  id: string;
  slug: string;
  name: string;
  at: number;
  /** Start of the result (text tools) or its file name; capped so storage stays small. */
  preview: string;
  /** The first text input at the time, when small enough to restore; otherwise omitted. */
  input?: string;
  size: number;
}

interface RecentTool {
  slug: string;
  name: string;
  at: number;
}

export interface WorkspaceState {
  hydrated: boolean;
  /** Remember options and layout on this device. */
  remember: boolean;
  options: Record<string, Record<string, OptionPrimitive>>;
  layouts: Record<string, ToolLayoutPrefs>;
  recent: RecentTool[];
  history: HistoryEntry[];
}

export const DEFAULT_LAYOUT: ToolLayoutPrefs = { split: 50, stacked: false, focus: false };
export const MIN_SPLIT = 20;
export const MAX_SPLIT = 80;
const RECENT_LIMIT = 12;
export const HISTORY_LIMIT = 30;
export const HISTORY_PER_TOOL = 8;
const HISTORY_TEXT_LIMIT = 20_000;
const TOOLS_LIMIT = 300;

/** Starting state before the saved one loads. */
export const initialWorkspaceState: WorkspaceState = {
  hydrated: false,
  remember: true,
  options: {},
  layouts: {},
  recent: [],
  history: [],
};

/** Keeps the pane split inside its limits. */
export const clampSplit = (n: number) => Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, Math.round(n)));

function trimOptions(state: WorkspaceState) {
  const slugs = Object.keys(state.options);
  if (slugs.length > TOOLS_LIMIT) for (const s of slugs.slice(0, slugs.length - TOOLS_LIMIT)) delete state.options[s];
}

const slice = createSlice({
  name: "workspace",
  initialState: initialWorkspaceState,
  reducers: {
    hydrate(state, action: PayloadAction<Partial<WorkspaceState> | null>) {
      const p = action.payload;
      if (p) {
        if (typeof p.remember === "boolean") state.remember = p.remember;
        if (p.options && typeof p.options === "object") state.options = p.options;
        if (p.layouts && typeof p.layouts === "object") state.layouts = p.layouts;
        if (Array.isArray(p.recent)) state.recent = p.recent.slice(0, RECENT_LIMIT);
        if (Array.isArray(p.history)) state.history = p.history.slice(0, HISTORY_LIMIT);
      }
      state.hydrated = true;
    },
    setRemember(state, action: PayloadAction<boolean>) {
      state.remember = action.payload;
      if (!action.payload) {
        state.options = {};
        state.layouts = {};
      }
    },
    saveOptions(state, action: PayloadAction<{ slug: string; values: Record<string, OptionPrimitive> }>) {
      if (!state.remember) return;
      const { slug, values } = action.payload;
      if (Object.keys(values).length === 0) delete state.options[slug];
      else state.options[slug] = values;
      trimOptions(state);
    },
    clearOptions(state, action: PayloadAction<string>) {
      delete state.options[action.payload];
    },
    setLayout(state, action: PayloadAction<{ slug: string; patch: Partial<ToolLayoutPrefs> }>) {
      if (!state.remember) return;
      const { slug, patch } = action.payload;
      const next = { ...DEFAULT_LAYOUT, ...state.layouts[slug], ...patch };
      next.split = clampSplit(next.split);
      state.layouts[slug] = next;
    },
    toolOpened(state, action: PayloadAction<{ slug: string; name: string; at: number }>) {
      const { slug, name, at } = action.payload;
      state.recent = [{ slug, name, at }, ...state.recent.filter((r) => r.slug !== slug)].slice(0, RECENT_LIMIT);
    },
    clearRecent(state) {
      state.recent = [];
    },
    addHistory(state, action: PayloadAction<HistoryEntry>) {
      const e = action.payload;
      const entry = { ...e, input: e.input !== undefined && e.input.length <= HISTORY_TEXT_LIMIT ? e.input : undefined };
      const last = state.history[0];
      if (last && last.slug === entry.slug && last.input === entry.input && last.preview === entry.preview) return;
      const same = state.history.filter((h) => h.slug === entry.slug).slice(0, HISTORY_PER_TOOL - 1);
      const others = state.history.filter((h) => h.slug !== entry.slug);
      state.history = [entry, ...same, ...others].sort((a, b) => b.at - a.at).slice(0, HISTORY_LIMIT);
    },
    removeHistory(state, action: PayloadAction<string>) {
      state.history = state.history.filter((h) => h.id !== action.payload);
    },
    clearHistory(state, action: PayloadAction<string | undefined>) {
      state.history = action.payload ? state.history.filter((h) => h.slug !== action.payload) : [];
    },
  },
});

export const workspaceActions = slice.actions;
export default slice.reducer;
