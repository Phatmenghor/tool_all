package com.shadowtools.free.features.management.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** A record that someone with service access changed the platform settings. */
@Entity
@Table(name = "audit_events")
@IdClass(AuditEventId.class)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class AuditEvent {

    @Id
    private String actor;

    @Id
    @Column(name = "happened_at")
    private long happenedAt;

    @Id
    private String event;
}
