package com.shadowtools.features.catalog.service.impl;

import com.shadowtools.features.catalog.component.ToolStrategies;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.service.ClientManifestService;
import com.shadowtools.features.catalog.service.ToolUsability;
import com.shadowtools.features.jobs.service.EngineRegistry;
import com.shadowtools.features.jobs.service.WorkerClient;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/** Evaluates catalog visibility and engine availability. */
@Service
@RequiredArgsConstructor
public class ToolUsabilityImpl implements ToolUsability {

    private final WorkerClient workerClient;
    private final ClientManifestService clientManifest;
    private final EngineRegistry engineRegistry;

    @Override
    public boolean isPubliclyVisibleAndUsable(ToolDefinition t) {
        return isPubliclyVisibleAndUsable(t, workerClient.availableTools());
    }

    @Override
    public boolean isPubliclyConfigured(ToolDefinition t) {
        if (t == null || Boolean.TRUE.equals(t.getIsDeleted())) return false;
        if (!Boolean.TRUE.equals(t.getActive())) return false;
        if (!Boolean.TRUE.equals(t.getEnabled())) return false;
        if (!Boolean.TRUE.equals(t.getPublished())) return false;
        if (Boolean.TRUE.equals(t.getArchived())) return false;
        if (t.getCategory() == null || t.getCategory().getStatus() == CategoryStatus.DISABLED)
            return false;
        if (t.getStatus() == null || !t.getStatus().isUsable()) return false;
        if (ToolStrategies.CLIENT_SIDE.equals(effectiveStrategy(t))) {
            return clientManifest.isAvailable(effectiveEngineCode(t));
        }
        return true;
    }

    @Override
    public boolean isPubliclyVisibleAndUsable(ToolDefinition t, Map<String, Boolean> workerAvail) {
        if (!isPubliclyConfigured(t)) return false;
        return isEngineAvailable(t, workerAvail);
    }

    @Override
    public boolean isEngineAvailable(ToolDefinition t) {
        return isEngineAvailable(t, workerClient.availableTools());
    }

    @Override
    public boolean isEngineAvailable(ToolDefinition t, Map<String, Boolean> workerAvail) {
        String code = effectiveEngineCode(t);
        String strategy = effectiveStrategy(t);
        return switch (strategy) {
            case ToolStrategies.CLIENT_SIDE -> clientManifest.isAvailable(code);
            case ToolStrategies.SERVER_PYTHON, ToolStrategies.PYTHON_WORKER ->
                    isWorkerAvailable(t, code, workerAvail);
            case ToolStrategies.HYBRID ->
                    clientManifest.isAvailable(code) || isWorkerAvailable(t, code, workerAvail);
            case ToolStrategies.SERVER_API ->
                    "free-api".equals(code) && engineRegistry.isRegistered(code);
            case ToolStrategies.JAVA_BACKEND -> engineRegistry.isRegistered(code);
            default -> isWorkerAvailable(t, code, workerAvail);
        };
    }

    @Override
    public String effectiveEngineCode(ToolDefinition t) {
        if (t.getPresetOf() != null) {
            ToolDefinition parent = t.getPresetOf();
            if (parent.getEngineCode() != null && !parent.getEngineCode().isBlank())
                return parent.getEngineCode();
            return parent.getSlug();
        }
        if (t.getEngineCode() != null && !t.getEngineCode().isBlank()) return t.getEngineCode();
        return t.getSlug();
    }

    @Override
    public String effectiveStrategy(ToolDefinition t) {
        String s =
                t.getPresetOf() != null && t.getPresetOf().getStrategy() != null
                        ? t.getPresetOf().getStrategy()
                        : t.getStrategy();
        return s == null ? ToolStrategies.SERVER_PYTHON : s;
    }

    private boolean isWorkerAvailable(
            ToolDefinition t, String code, Map<String, Boolean> workerAvail) {
        if (workerAvail == null) return false;
        if (Boolean.TRUE.equals(workerAvail.get(code))) return true;
        return Boolean.TRUE.equals(workerAvail.get(t.getSlug()));
    }
}
