import { createSlice } from "@reduxjs/toolkit";
import { JobResponse, Paged, ToolSummary, PlanLimits } from "@/types/catalog";
import {
  addFavoriteToolService,
  fetchFavoriteIdsService,
  fetchHistoryService,
  fetchPlanLimitsService,
  removeFavoriteToolService,
} from "../thunks/account-thunks";

interface AccountState {
  limits: PlanLimits | null;
  favorites: ToolSummary[];
  favoritesLoaded: boolean;
  history: Paged<JobResponse> | null;
  isHistoryLoading: boolean;
}

const initialState: AccountState = { limits: null, favorites: [], favoritesLoaded: false, history: null, isHistoryLoading: true };

const accountSlice = createSlice({
  name: "account",
  initialState,
  reducers: {
    resetAccount: (state) => {
      state.favorites = [];
      state.favoritesLoaded = false;
      state.history = null;
    },
  },
  extraReducers: (b) => {
    b.addCase(fetchPlanLimitsService.fulfilled, (s, a) => {
      s.limits = a.payload;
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
      });
  },
});

export const { resetAccount } = accountSlice.actions;
export default accountSlice.reducer;
