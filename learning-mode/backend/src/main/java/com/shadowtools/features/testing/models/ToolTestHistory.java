package com.shadowtools.features.testing.models;

import com.shadowtools.enums.TestSource;
import com.shadowtools.enums.TestStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

/** One append-only testing history entry. */
@Entity
@Immutable
@Table(name = "tool_test_history")
@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ToolTestHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "tool_id", nullable = false)
    private UUID toolId;

    @Column(name = "slug", nullable = false, length = 160)
    private String slug;

    /** When the recorded thing happened: for automated evidence, the time the test ran. */
    @Column(name = "occurred_at", nullable = false)
    private Instant at;

    /** When it was stored. */
    @Column(name = "recorded_at", nullable = false)
    private Instant recordedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "source", nullable = false, length = 20)
    private TestSource source;

    @Enumerated(EnumType.STRING)
    @Column(name = "previous_status", length = 20)
    private TestStatus previousStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "new_status", length = 20)
    private TestStatus newStatus;

    @Column(name = "checklist_json", columnDefinition = "TEXT")
    private String checklistJson;

    @Column(name = "remarks", columnDefinition = "TEXT")
    private String remarks;

    @Column(name = "expected_result", columnDefinition = "TEXT")
    private String expected;

    @Column(name = "actual_result", columnDefinition = "TEXT")
    private String actual;

    @Column(name = "issue_type", length = 30)
    private String issueType;

    @Column(name = "severity", length = 10)
    private String severity;

    @Column(name = "tested_by")
    private String testedBy;

    @Column(name = "tool_version", length = 20)
    private String toolVersion;

    @Column(name = "git_commit", length = 64)
    private String gitCommit;

    @Column(name = "retest_reason", length = 1600)
    private String retestReason;
}
