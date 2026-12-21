package com.shadowtools.features.admin.models;

import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Immutable record of an administrative action. */
@Entity
@Table(
        name = "audit_logs",
        indexes = {
            @Index(name = "idx_audit_actor", columnList = "actor_email"),
            @Index(name = "idx_audit_entity", columnList = "entity_type, entity_id"),
            @Index(name = "idx_audit_created", columnList = "created_at")
        })
@Getter
@Setter
@NoArgsConstructor
public class AuditLog extends BaseUUIDEntity {

    @Column(name = "actor_email", nullable = false, length = 255)
    private String actorEmail;

    @Column(name = "action", nullable = false, length = 40)
    private String action;

    @Column(name = "entity_type", nullable = false, length = 60)
    private String entityType;

    @Column(name = "entity_id", length = 64)
    private String entityId;

    @Column(name = "details", length = 2000)
    private String details;
}
