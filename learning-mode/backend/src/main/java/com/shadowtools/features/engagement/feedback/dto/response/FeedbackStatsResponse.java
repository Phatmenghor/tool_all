package com.shadowtools.features.engagement.feedback.dto.response;

import com.shadowtools.shared.dto.DateCount;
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
    List<DateCount> daily30d;
    List<ToolFeedbackCount> topTools;
    List<FeedbackResponse> recent;
}
