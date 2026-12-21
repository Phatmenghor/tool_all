package com.shadowtools.features.admin.dto;

import java.util.List;
import java.util.Map;

/** Response types for the administrator dashboard and tool previews. */
public final class AdminDtos {
    private AdminDtos() {}

    // ── Responses ──

    /** One day of jobs: completed (incl. expired results), failed, and still queued / running. */
    public record JobsDay(String date, long completed, long failed, long other) {}

    /** One day with a single count (sign-ups, feedback). */
    public record CountDay(String date, long count) {}

    /** Feedback summary shown on the dashboard. */
    public record FeedbackSummary(long total, long unread, long pending, Double avgRating) {}

    /**
     * GET /admin/dashboard: totals, 14/30-day series, 7-day breakdowns, tool statuses and live
     * worker availability.
     */
    public record DashboardResponse(
            long users,
            long usersLast30d,
            long jobsLast24h,
            Map<String, Long> jobsByStatus7d,
            List<Map<String, Object>> topTools7d,
            Map<String, Long> toolsByStatus,
            Map<String, Boolean> workerTools,
            boolean workerReachable,
            List<JobsDay> jobsDaily14d,
            List<CountDay> signupsDaily30d,
            List<CountDay> feedbackDaily30d,
            Long avgDurationMs7d,
            long inputBytes7d,
            long inputFiles7d,
            FeedbackSummary feedback) {}
}
