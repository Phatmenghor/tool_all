package com.shadowtools.features.testing.dto.response;

import com.shadowtools.enums.CheckStatus;
import com.shadowtools.enums.TestSource;
import com.shadowtools.enums.TestStatus;
import java.time.Instant;
import java.util.Map;

public record TestHistoryEntry(Instant at, TestSource source, TestStatus previousStatus, TestStatus newStatus,
        Map<String, CheckStatus> checklist, String remarks, String expected, String actual, String issueType,
        String severity, String testedBy, String toolVersion, String gitCommit, String retestReason) {}
