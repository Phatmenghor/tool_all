package com.shadowtools.features.masterdata.dto.response;

import java.util.List;
import java.util.Map;
import lombok.Value;

/**
 * GET /admin/dashboard: totals, 14/30-day series, 7-day breakdowns, tool statuses and live worker
 * availability.
 */
@Value
public class DashboardResponse {

    long users;
    long usersLast30d;
    long jobsLast24h;
    Map<String, Long> jobsByStatus7d;
    List<TopToolUsage> topTools7d;
    Map<String, Long> toolsByStatus;
    Map<String, Boolean> workerTools;
    boolean workerReachable;
    List<JobsDay> jobsDaily14d;
    List<CountDay> signupsDaily30d;
    List<CountDay> feedbackDaily30d;
    Long avgDurationMs7d;
    long inputBytes7d;
    long inputFiles7d;
    FeedbackSummary feedback;

    public boolean getWorkerReachable() {
        return workerReachable;
    }
}
