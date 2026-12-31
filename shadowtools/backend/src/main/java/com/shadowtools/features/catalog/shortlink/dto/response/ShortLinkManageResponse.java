package com.shadowtools.features.catalog.shortlink.dto.response;

import java.util.List;

public record ShortLinkManageResponse(
        String code,
        String shortUrl,
        String url,
        String createdAt,
        String expiresAt,
        boolean expired,
        boolean passwordProtected,
        long totalClicks,
        long clicksLast30Days,
        List<Day> daily) {

    /** {@code day} is an ISO date (UTC); one entry per day for the last 30 days, zeros included. */
    public record Day(String day, long count) {}
}
