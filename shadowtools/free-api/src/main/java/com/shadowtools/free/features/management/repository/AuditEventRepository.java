package com.shadowtools.free.features.management.repository;

import com.shadowtools.free.features.management.models.AuditEvent;
import com.shadowtools.free.features.management.models.AuditEventId;
import org.springframework.data.jpa.repository.JpaRepository;

/** Database access for the settings audit trail. */
public interface AuditEventRepository extends JpaRepository<AuditEvent, AuditEventId> {}
