package com.shadowtools.features.testing.dto.response;

import com.shadowtools.enums.OverallStatus;
import com.shadowtools.enums.TestStatus;
import com.shadowtools.enums.ToolStatus;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.UUID;

/** One tool in the testing listing. */
public record TestRow(UUID toolId, String slug, String name, String categoryName, String subcategoryName,
        String groupName, String strategy, ToolStatus toolStatus, LocalDateTime createdAt,
        TestStatus automatedStatus, TestStatus manualStatus, OverallStatus overallStatus, boolean retestRequired,
        String retestReason, Instant lastTestedAt, String testedBy, String issueType, String severity,
        String remarks, String priority, long version) {}
