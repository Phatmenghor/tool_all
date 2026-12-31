package com.shadowtools.features.engagement.usage.dto.response;

import lombok.Value;

import java.util.List;

/** Everything the admin dashboard shows about tool usage, from real rows only. */
@Value
public class UsageStatsResponse {

    int days;
    boolean includeTest;
    long totalViews;
    long viewsToday;
    long views7d;
    long views30d;
    long viewsInWindow;
    long registeredViews;
    long guestViews;
    long uniqueUsers;
    long uniqueGuests;
    long testRecords;
    List<DailyUsage> daily;
    List<ToolRank> popular;
    List<ToolRank> trending;
    List<CategoryViews> categories;
    List<ToolUsageLogResponse> recent;
}
