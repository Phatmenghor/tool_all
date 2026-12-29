package com.shadowtools.features.testing.dto.response;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.shadowtools.enums.CheckStatus;
import com.shadowtools.enums.TestStatus;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/** A row plus everything the review form shows. */
public record TestDetail(@JsonUnwrapped TestRow row, String toolVersion, String gitCommit,
        Map<String, CheckStatus> checklist, List<String> applicable, boolean draft, String expected, String actual,
        String suggestions, boolean hasAttachment, AutomatedEvidence automatedEvidence) {

    public record AutomatedEvidence(TestStatus status, String source, String note, Instant testedAt,
            String gitCommit) {}
}
