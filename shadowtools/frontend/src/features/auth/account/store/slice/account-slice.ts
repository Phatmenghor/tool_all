/** Redux slice for account state. */
import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { JobResponse, Paged, ToolSummary, PlanLimits } from "@/features/catalogs";
import {
  addFavoriteToolService,
  fetchFavoriteIdsService,
  fetchHistoryService,
  removeFavoriteToolService,
} from "../thunks/account-thunks";

interface AccountState {
  limits: PlanLimits | null;
  favorites: ToolSummary[];
  favoritesLoaded: boolean;
  history: Paged<JobResponse> | null;
  isHistoryLoading: boolean;
}

const initialState: AccountState = {
  limits: null,
  favorites: [],
  favoritesLoaded: false,
  history: null,
  isHistoryLoading: true,
};

const accountSlice = createSlice({
  name: "account",
  initialState,
  reducers: {
    resetAccount: (state) => {
      state.favorites = [];
      state.favoritesLoaded = false;
      state.history = null;
    },
    optimisticAddFavorite: (state, action: PayloadAction<ToolSummary>) => {
      const idx = state.favorites.findIndex((t) => t.id === action.payload.id);
      if (idx === -1) {
        state.favorites = [action.payload, ...state.favorites];
      } else {
        state.favorites[idx] = action.payload;
      }
      state.favoritesLoaded = true;
    },
    optimisticRemoveFavorite: (state, action: PayloadAction<string>) => {
      state.favorites = state.favorites.filter((t) => t.id !== action.payload);
      state.favoritesLoaded = true;
    },
    reconcileFavorite: (state, action: PayloadAction<ToolSummary>) => {
      const idx = state.favorites.findIndex((t) => t.id === action.payload.id);
      if (idx !== -1) {
        state.favorites[idx] = action.payload;
      }
    },
    rollbackFavorites: (state, action: PayloadAction<ToolSummary[]>) => {
      state.favorites = action.payload;
      state.favoritesLoaded = true;
    },
  },
  extraReducers: (b) => {
    b.addCase(fetchFavoriteIdsService.fulfilled, (s, a) => {
      s.favorites = a.payload;
      s.favoritesLoaded = true;
    })
      .addCase(removeFavoriteToolService.fulfilled, (s, a) => {
        s.favorites = s.favorites.filter((t) => t.id !== a.payload);
      })
      .addCase(addFavoriteToolService.fulfilled, (s, a) => {
        if (a.payload && typeof a.payload === "object") {
          const idx = s.favorites.findIndex((t) => t.id === a.payload!.id);
          if (idx === -1) s.favorites = [a.payload, ...s.favorites];
          else s.favorites[idx] = a.payload;
        }
      })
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

export const {
  resetAccount,
  optimisticAddFavorite,
  optimisticRemoveFavorite,
  reconcileFavorite,
  rollbackFavorites,
} = accountSlice.actions;
export default accountSlice.reducer;
