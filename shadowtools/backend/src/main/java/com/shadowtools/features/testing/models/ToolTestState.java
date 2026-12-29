package com.shadowtools.features.testing.models;

import com.shadowtools.enums.OverallStatus;
import com.shadowtools.enums.TestStatus;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Current testing state of one tool. Manual and automated results live in separate columns. */
@Entity
@Table(name = "tool_test_states")
@Getter
@Setter
@NoArgsConstructor
public class ToolTestState {

    @Id
    @Column(name = "tool_id", nullable = false, updatable = false)
    private UUID toolId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tool_id", insertable = false, updatable = false)
    private ToolDefinition tool;

    @Version
    @Column(name = "version", nullable = false)
    private Long version = 0L;

    @Enumerated(EnumType.STRING)
    @Column(name = "automated_status", nullable = false, length = 20)
    private TestStatus automatedStatus = TestStatus.NOT_TESTED;

    @Enumerated(EnumType.STRING)
    @Column(name = "manual_status", nullable = false, length = 20)
    private TestStatus manualStatus = TestStatus.NOT_TESTED;

    @Enumerated(EnumType.STRING)
    @Column(name = "overall_status", nullable = false, length = 20)
    private OverallStatus overallStatus = OverallStatus.PENDING;

    @Column(name = "retest_required", nullable = false)
    private boolean retestRequired;

    /** The pending reasons below, joined. */
    @Column(name = "retest_reason", length = 1600)
    private String retestReason;

    /** Asked for by an administrator; answered by a manual result. */
    @Column(name = "retest_admin_reason", length = 500)
    private String retestAdminReason;

    /** The tool changed since the manual pass; answered by a manual result. */
    @Column(name = "retest_manual_reason", length = 500)
    private String retestManualReason;

    /** The automated result is out of date; answered only by a later automated run. */
    @Column(name = "retest_auto_reason", length = 500)
    private String retestAutoReason;

    @Column(name = "draft", nullable = false)
    private boolean draft;

    @Column(name = "checklist_json", columnDefinition = "TEXT")
    private String checklistJson;

    @Column(name = "issue_type", length = 30)
    private String issueType;

    @Column(name = "severity", length = 10)
    private String severity;

    @Column(name = "priority", length = 10)
    private String priority;

    @Column(name = "expected_result", columnDefinition = "TEXT")
    private String expected;

    @Column(name = "actual_result", columnDefinition = "TEXT")
    private String actual;

    @Column(name = "remarks", columnDefinition = "TEXT")
    private String remarks;

    @Column(name = "suggestions", columnDefinition = "TEXT")
    private String suggestions;

    @Column(name = "tested_by")
    private String testedBy;

    @Column(name = "manual_tested_at")
    private Instant manualTestedAt;

    @Column(name = "last_tested_at")
    private Instant lastTestedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @Column(name = "tool_version", length = 20)
    private String toolVersion;

    @Column(name = "git_commit", length = 64)
    private String gitCommit;

    @Column(name = "automated_source", length = 200)
    private String automatedSource;

    @Column(name = "automated_note", length = 2000)
    private String automatedNote;

    @Column(name = "automated_tested_at")
    private Instant automatedTestedAt;

    @Column(name = "automated_git_commit", length = 64)
    private String automatedGitCommit;

    @Column(name = "automated_fingerprints", length = 1000)
    private String automatedFingerprints;

    /** Fingerprints in force when the manual pass was given. */
    @Column(name = "manual_fingerprints", length = 1000)
    private String manualFingerprints;

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }
}
