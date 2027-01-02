package com.shadowtools.features.catalog.masterdata.service;

import com.shadowtools.enums.ToolTestStatus;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolTestStatusResponse;
import java.util.Collection;
import java.util.Set;
import java.util.UUID;

/** The owner's private test marks, visible to admins only. */
public interface ToolTestMarkService {
    /** Which of these tools are marked as tested. */
    Set<UUID> markedAmong(Collection<UUID> toolIds);

    ToolTestStatusResponse set(UUID toolId, ToolTestStatus status);
}
