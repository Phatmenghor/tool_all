package com.shadowtools.features.masterdata.dto.response;

import java.util.List;
import java.util.Map;
import lombok.Value;

/** GET /admin/dashboard: user totals, 30-day series, tool statuses and the feedback summary. */
@Value
public class DashboardResponse {

    long users;
    long usersLast30d;
    Map<String, Long> toolsByStatus;
    List<CountDay> signupsDaily30d;
    List<CountDay> feedbackDaily30d;
    FeedbackSummary feedback;
}
