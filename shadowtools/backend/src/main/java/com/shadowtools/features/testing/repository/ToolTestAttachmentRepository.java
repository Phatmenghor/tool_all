package com.shadowtools.features.testing.repository;

import com.shadowtools.features.testing.models.ToolTestAttachment;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ToolTestAttachmentRepository extends JpaRepository<ToolTestAttachment, UUID> {}
