package com.shadowtools.features.catalog.service;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.jobs.service.EngineRegistry;
import com.shadowtools.features.jobs.service.WorkerClient;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import java.util.Map;

/**
 * Single source of truth for whether a tool is publicly usable across
 * catalog listing, detail, search, sitemap, related tools, category counts, and job submission.
 */
public interface ToolUsability {

    boolean isPubliclyVisibleAndUsable(ToolDefinition t);

    boolean isPubliclyConfigured(ToolDefinition t);

    boolean isPubliclyVisibleAndUsable(ToolDefinition t, Map<String, Boolean> workerAvail);

    boolean isEngineAvailable(ToolDefinition t);

    boolean isEngineAvailable(ToolDefinition t, Map<String, Boolean> workerAvail);

    String effectiveEngineCode(ToolDefinition t);

    String effectiveStrategy(ToolDefinition t);
}
