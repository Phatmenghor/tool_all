package com.shadowtools.free.features.auth.dto.response;

import java.util.List;
import java.util.Map;
import lombok.Data;
import lombok.Value;

/** Request statistics of one sandbox: totals, method and status split, daily counts and top routes. */
@Data
public class ApiKeyStatisticsResponse {
    private long totalRequests;
    private long requestsToday;
    private long successful;
    private long failed;
    private long averageResponseMs;
    private Map<String, Long> methods;
    private Map<String, Long> statuses;
    private List<DailyCount> daily;
    private List<EndpointCount> topEndpoints;

    /** Requests made on one UTC day. */
    @Value
    public static class DailyCount {
        String date;
        long count;
    }

    /** Requests made to one route. */
    @Value
    public static class EndpointCount {
        String endpoint;
        long count;
    }
}
