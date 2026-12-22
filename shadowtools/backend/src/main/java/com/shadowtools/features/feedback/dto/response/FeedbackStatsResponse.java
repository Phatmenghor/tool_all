package com.shadowtools.features.feedback.dto.response;

import java.util.List;
import java.util.Map;
import lombok.Value;

/** Everything the admin overview needs in one call. */
@Value
public class FeedbackStatsResponse {

    long total;
    long unread;
    Map<String, Long> byStatus;
    Double avgRating;
    long ratingCount;
    Map<Integer, Long> ratingDistribution;
    List<DailyCount> daily30d;
    List<ToolFeedbackCount> topTools;
    List<FeedbackResponse> recent;
}
