package com.shadowtools.features.catalog.masterdata.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** Kept apart from the tool so that marking it never touches the tool's caches or updatedAt. */
@Entity
@Table(name = "tool_test_marks")
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class ToolTestMark {
    @Id
    @Column(name = "tool_id", nullable = false)
    private UUID toolId;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
}
