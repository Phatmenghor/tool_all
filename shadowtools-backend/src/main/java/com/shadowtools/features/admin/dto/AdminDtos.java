package com.shadowtools.features.admin.dto;

import java.util.List;
import java.util.Map;

public final class AdminDtos {
    private AdminDtos() {}

    // ── Responses ──

    /** GET /admin/dashboard: user + job counts, 7-day job breakdowns, tool statuses and live worker availability. */
    public record DashboardResponse(long users, long jobsLast24h, Map<String, Long> jobsByStatus7d, List<Map<String, Object>> topTools7d,
                            Map<String, Long> toolsByStatus, Map<String, Boolean> workerTools, boolean workerReachable) {}
}
