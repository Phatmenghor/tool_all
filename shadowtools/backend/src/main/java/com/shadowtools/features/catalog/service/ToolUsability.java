package com.shadowtools.features.catalog.service;

import com.shadowtools.features.catalog.models.ToolDefinition;
import java.util.Map;

/**
 * Single source of truth for whether a tool is publicly usable across catalog listing, detail,
 * search, sitemap, related tools, category counts, and job submission.
 */
public interface ToolUsability {

    /** Checks catalog visibility and effective engine availability. */
    boolean isPubliclyVisibleAndUsable(ToolDefinition t);

    /** Checks publication and implementation metadata without requiring worker health. */
    boolean isPubliclyConfigured(ToolDefinition t);

    /** Checks catalog visibility and effective engine availability. */
    boolean isPubliclyVisibleAndUsable(ToolDefinition t, Map<String, Boolean> workerAvail);

    /** Checks whether the effective tool engine is available. */
    boolean isEngineAvailable(ToolDefinition t);

    /** Checks whether the effective tool engine is available. */
    boolean isEngineAvailable(ToolDefinition t, Map<String, Boolean> workerAvail);

    /** Resolves the processing engine used for the tool or its preset. */
    String effectiveEngineCode(ToolDefinition t);

    /** Resolves the execution strategy used for the tool or its preset. */
    String effectiveStrategy(ToolDefinition t);
}
