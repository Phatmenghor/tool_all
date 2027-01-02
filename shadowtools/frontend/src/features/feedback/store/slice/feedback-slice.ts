/**
 * Tool feedback - admin meta state: unread count (sidebar badge) and the overview stats.
 * The list itself goes through useServerList (cached in listCache).
 */
import { createSlice } from "@reduxjs/toolkit";
import { FeedbackStats } from "../models/response/feedback-response";
import { fetchFeedbackStatsService, fetchFeedbackUnreadService } from "../thunks/feedback-thunks";

interface FeedbackMetaState {
  unread: number;
  stats: FeedbackStats | null;
  isStatsLoading: boolean;
  statsError: string | null;
  /** Latest stats request: a late answer of an older one is dropped. */
  statsRequestId: string | null;
}

const initialState: FeedbackMetaState = { unread: 0, stats: null, isStatsLoading: false, statsError: null, statsRequestId: null };

const feedbackSlice = createSlice({
  name: "feedback",
  initialState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchFeedbackUnreadService.fulfilled, (s, a) => {
      s.unread = a.payload;
    })
      .addCase(fetchFeedbackStatsService.pending, (s, a) => {
        s.isStatsLoading = true;
        s.statsRequestId = a.meta.requestId;
      })
      .addCase(fetchFeedbackStatsService.fulfilled, (s, a) => {
        if (s.statsRequestId !== a.meta.requestId) return;
        s.isStatsLoading = false;
        s.stats = a.payload;
        s.statsError = null;
        s.unread = a.payload.unread;
      })
      .addCase(fetchFeedbackStatsService.rejected, (s, a) => {
        if (s.statsRequestId !== a.meta.requestId) return;
        s.isStatsLoading = false;
        s.statsError = a.payload as string;
      });
  },
});

export default feedbackSlice.reducer;
