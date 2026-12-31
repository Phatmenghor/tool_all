package com.shadowtools.features.engagement.usage.service;

import com.shadowtools.features.engagement.usage.dto.request.PopularToolsRequest;
import com.shadowtools.features.engagement.usage.dto.request.UsageStatsRequest;
import com.shadowtools.features.engagement.usage.dto.response.ToolRank;
import com.shadowtools.features.engagement.usage.dto.response.UsageStatsResponse;

import java.util.List;

/** Dashboard numbers and the public popular / trending lists, all from real usage rows. */
public interface UsageStatsService {

    UsageStatsResponse adminStats(UsageStatsRequest request);

    /** Public: tools opened most in the window; test rows and hidden tools are left out. */
    List<ToolRank> popular(PopularToolsRequest request);

    /** Public: tools that gained the most views against the window before. */
    List<ToolRank> trending(PopularToolsRequest request);

    /** Forgets the short-lived public lists (called after staff change records). */
    void evictPublicCache();
}
