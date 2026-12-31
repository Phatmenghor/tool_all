package com.shadowtools.features.engagement.usage.controller;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.features.engagement.usage.dto.request.PopularToolsRequest;
import com.shadowtools.features.engagement.usage.dto.request.UsageTrackRequest;
import com.shadowtools.features.engagement.usage.dto.response.ToolRank;
import com.shadowtools.features.engagement.usage.dto.response.UsageTrackReceipt;
import com.shadowtools.features.engagement.usage.service.UsageStatsService;
import com.shadowtools.features.engagement.usage.service.UsageTrackingService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Anyone can log a tool opening and read the popular and trending lists. */
@RestController
@RequestMapping(ApiPaths.PUBLIC_TOOL_USAGE)
@RequiredArgsConstructor
public class PublicToolUsageController {

    private final UsageTrackingService trackingService;
    private final UsageStatsService statsService;

    /** One call per opening; always a success so a tool never fails because of tracking. */
    @PostMapping("/track")
    public ResponseEntity<ApiResponse<UsageTrackReceipt>> track(
            @Valid @RequestBody UsageTrackRequest body, HttpServletRequest request) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool usage received",
                        trackingService.track(body, ClientIpUtils.getClientIp(request))));
    }

    @PostMapping("/popular")
    public ResponseEntity<ApiResponse<List<ToolRank>>> popular(
            @Valid @RequestBody(required = false) PopularToolsRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Popular tools retrieved successfully",
                        statsService.popular(body == null ? new PopularToolsRequest() : body)));
    }

    @PostMapping("/trending")
    public ResponseEntity<ApiResponse<List<ToolRank>>> trending(
            @Valid @RequestBody(required = false) PopularToolsRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Trending tools retrieved successfully",
                        statsService.trending(body == null ? new PopularToolsRequest() : body)));
    }
}
