import { createSlice } from "@reduxjs/toolkit";
import { JobResponse, Paged, ToolSummary, UsageSnapshot } from "@/types/catalog";
import {
  addFavoriteToolService,
  fetchFavoriteIdsService,
  fetchHistoryService,
  fetchSubscriptionService,
  fetchUsageService,
  removeFavoriteToolService,
  SubscriptionView,
} from "../thunks/account-thunks";

interface AccountState {
  usage: UsageSnapshot | null;
  favorites: ToolSummary[];
  favoritesLoaded: boolean;
  history: Paged<JobResponse> | null;
  isHistoryLoading: boolean;
  subscription: SubscriptionView | null;
}

const initialState: AccountState = { usage: null, favorites: [], favoritesLoaded: false, history: null, isHistoryLoading: true, subscription: null };

const accountSlice = createSlice({
  name: "account",
  initialState,
  reducers: {
    resetAccount: (state) => {
      state.favorites = [];
      state.favoritesLoaded = false;
      state.history = null;
      state.subscription = null;
    },
    /** After a job succeeds the server already counted it; mirror that locally without a refetch. */
    usageConsumed: (state) => {
      if (state.usage) {
        state.usage.usedToday += 1;
        state.usage.remaining = Math.max(0, state.usage.remaining - 1);
      }
    },
  },
  extraReducers: (b) => {
    b.addCase(fetchUsageService.fulfilled, (s, a) => {
      s.usage = a.payload;
    })
      .addCase(fetchFavoriteIdsService.fulfilled, (s, a) => {
        s.favorites = a.payload;
        s.favoritesLoaded = true;
      })
      .addCase(removeFavoriteToolService.fulfilled, (s, a) => {
        s.favorites = s.favorites.filter((t) => t.id !== a.payload);
      })
      .addCase(addFavoriteToolService.fulfilled, () => undefined)
      .addCase(fetchHistoryService.pending, (s) => {
        s.isHistoryLoading = true;
      })
      .addCase(fetchHistoryService.fulfilled, (s, a) => {
        s.isHistoryLoading = false;
        s.history = a.payload;
      })
      .addCase(fetchHistoryService.rejected, (s) => {
        s.isHistoryLoading = false;
      })
      .addCase(fetchSubscriptionService.fulfilled, (s, a) => {
        s.subscription = a.payload;
      });
  },
});

export const { resetAccount, usageConsumed } = accountSlice.actions;
export default accountSlice.reducer;
