package com.shadowtools.features.catalog.masterdata.dto.response;

import com.shadowtools.shared.dto.DateCount;
import java.util.List;
import java.util.Map;
import lombok.Value;

/** GET /admin/dashboard: user totals, 30-day series, tool statuses and the feedback summary. */
@Value
public class DashboardResponse {

    long users;
    long usersLast30d;
    Map<String, Long> toolsByStatus;
    List<DateCount> signupsDaily30d;
    List<DateCount> feedbackDaily30d;
    FeedbackSummary feedback;
}
