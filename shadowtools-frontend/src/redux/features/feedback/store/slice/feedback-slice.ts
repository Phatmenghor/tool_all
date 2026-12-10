/**
 * Tool feedback - admin meta state: unread count (sidebar badge) and the overview stats.
 * The list itself goes through useServerList (cached in listCache).
 */
import { createSlice } from "@reduxjs/toolkit";
import { FeedbackStats } from "../models/response/feedback-response";
import { fetchFeedbackStatsService, fetchFeedbackUnreadService } from "../thunks/feedback-thunks";

export interface FeedbackMetaState {
  unread: number;
  stats: FeedbackStats | null;
  isStatsLoading: boolean;
}

const initialState: FeedbackMetaState = { unread: 0, stats: null, isStatsLoading: false };

const feedbackSlice = createSlice({
  name: "feedback",
  initialState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchFeedbackUnreadService.fulfilled, (s, a) => {
      s.unread = a.payload;
    })
      .addCase(fetchFeedbackStatsService.pending, (s) => {
        s.isStatsLoading = true;
      })
      .addCase(fetchFeedbackStatsService.fulfilled, (s, a) => {
        s.isStatsLoading = false;
        s.stats = a.payload;
        s.unread = a.payload.unread;
      })
      .addCase(fetchFeedbackStatsService.rejected, (s) => {
        s.isStatsLoading = false;
      });
  },
});

export default feedbackSlice.reducer;
