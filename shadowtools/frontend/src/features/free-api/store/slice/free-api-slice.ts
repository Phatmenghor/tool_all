/**
 * Free API - keys, the selected key's usage and statistics, the one-time secret and request history.
 */
import { PayloadAction, createSlice } from "@reduxjs/toolkit";
import { ApiKey, ApiKeyStatistics, ApiKeyUsage, HistoryEntry } from "../models/free-api-models";
import {
  createApiKeyService,
  deleteApiKeyService,
  fetchApiKeyStatisticsService,
  fetchApiKeyUsageService,
  fetchApiKeysService,
  renameApiKeyService,
  runApiKeyActionService,
} from "../thunks/free-api-thunks";

const HISTORY_LIMIT = 20;

export interface FreeApiState {
  keys: ApiKey[];
  isLoading: boolean;
  /** A freshly created or regenerated secret; cleared when dismissed. */
  newSecret: string | null;
  usage: ApiKeyUsage | null;
  statistics: ApiKeyStatistics | null;
  history: HistoryEntry[];
}

const initialState: FreeApiState = {
  keys: [],
  isLoading: false,
  newSecret: null,
  usage: null,
  statistics: null,
  history: [],
};

/** Replaces a key in the list, keeping the secret out of the stored listing. */
function upsert(state: FreeApiState, key: ApiKey) {
  const { secret, ...listing } = key;
  state.newSecret = secret ?? state.newSecret;
  const index = state.keys.findIndex((k) => k.id === key.id);
  if (index >= 0) state.keys[index] = listing;
  else state.keys.unshift(listing);
}

const freeApiSlice = createSlice({
  name: "freeApi",
  initialState,
  reducers: {
    dismissSecret(state) {
      state.newSecret = null;
    },
    addHistory(state, action: PayloadAction<HistoryEntry>) {
      state.history = [action.payload, ...state.history].slice(0, HISTORY_LIMIT);
    },
    clearHistory(state) {
      state.history = [];
    },
  },
  extraReducers: (b) => {
    b.addCase(fetchApiKeysService.pending, (s) => {
      s.isLoading = true;
    })
      .addCase(fetchApiKeysService.fulfilled, (s, a) => {
        s.isLoading = false;
        s.keys = a.payload;
      })
      .addCase(fetchApiKeysService.rejected, (s) => {
        s.isLoading = false;
      })
      .addCase(createApiKeyService.fulfilled, (s, a) => upsert(s, a.payload))
      .addCase(renameApiKeyService.fulfilled, (s, a) => upsert(s, a.payload))
      .addCase(runApiKeyActionService.fulfilled, (s, a) => upsert(s, a.payload))
      .addCase(deleteApiKeyService.fulfilled, (s, a) => {
        s.keys = s.keys.filter((k) => k.id !== a.payload);
      })
      .addCase(fetchApiKeyUsageService.fulfilled, (s, a) => {
        s.usage = a.payload;
      })
      .addCase(fetchApiKeyStatisticsService.fulfilled, (s, a) => {
        s.statistics = a.payload;
      });
  },
});

export const { dismissSecret, addHistory, clearHistory } = freeApiSlice.actions;
export default freeApiSlice.reducer;
