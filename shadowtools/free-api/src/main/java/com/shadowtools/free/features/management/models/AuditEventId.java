package com.shadowtools.free.features.management.models;

import java.io.Serializable;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

/** An audit event is identified by who did it, when and what. */
@EqualsAndHashCode
@NoArgsConstructor
@AllArgsConstructor
public class AuditEventId implements Serializable {
    private String actor;
    private long happenedAt;
    private String event;
}
