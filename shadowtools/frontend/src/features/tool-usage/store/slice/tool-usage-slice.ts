/**
 * Tool usage logs - admin meta state: the overview stats shown on the dashboard.
 * The list itself goes through useServerList (cached in listCache).
 */
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { ToolUsageStats } from "../models/response/tool-usage-response";
import { fetchToolUsageStatsService } from "../thunks/tool-usage-thunks";

interface ToolUsageState {
  stats: ToolUsageStats | null;
  isStatsLoading: boolean;
  statsError: string | null;
  /** Latest stats request: an older answer (another window) is dropped. */
  statsRequestId: string | null;
  /** Dashboard window and the test-record switch (default: real traffic only). */
  days: number;
  includeTest: boolean;
}

const initialState: ToolUsageState = {
  stats: null,
  isStatsLoading: false,
  statsError: null,
  statsRequestId: null,
  days: 30,
  includeTest: false,
};

const toolUsageSlice = createSlice({
  name: "toolUsage",
  initialState,
  reducers: {
    setUsageIncludeTest(s, a: PayloadAction<boolean>) {
      s.includeTest = a.payload;
    },
    setUsageDays(s, a: PayloadAction<number>) {
      s.days = a.payload;
    },
  },
  extraReducers: (b) => {
    b.addCase(fetchToolUsageStatsService.pending, (s, a) => {
      s.isStatsLoading = true;
      s.statsRequestId = a.meta.requestId;
    })
      .addCase(fetchToolUsageStatsService.fulfilled, (s, a) => {
        if (s.statsRequestId !== a.meta.requestId) return;
        s.isStatsLoading = false;
        s.statsError = null;
        s.stats = a.payload;
      })
      .addCase(fetchToolUsageStatsService.rejected, (s, a) => {
        if (s.statsRequestId !== a.meta.requestId) return;
        s.isStatsLoading = false;
        s.statsError = (a.payload as string) || "Could not load the usage statistics";
      });
  },
});

export const { setUsageIncludeTest, setUsageDays } = toolUsageSlice.actions;
export default toolUsageSlice.reducer;
