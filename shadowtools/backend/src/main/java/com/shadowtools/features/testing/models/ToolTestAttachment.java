package com.shadowtools.features.testing.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** The optional screenshot an administrator attached to a tool's review. */
@Entity
@Table(name = "tool_test_attachments")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class ToolTestAttachment {

    @Id
    @Column(name = "tool_id", nullable = false, updatable = false)
    private UUID toolId;

    @Column(name = "content_type", nullable = false, length = 40)
    private String contentType;

    @Column(name = "content", nullable = false)
    private byte[] content;

    @Column(name = "uploaded_at", nullable = false)
    private Instant uploadedAt;

    @Column(name = "uploaded_by")
    private String uploadedBy;
}
