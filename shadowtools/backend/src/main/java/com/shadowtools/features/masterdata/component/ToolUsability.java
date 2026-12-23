package com.shadowtools.features.masterdata.component;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Evaluates category visibility and engine availability. */
@Component
@RequiredArgsConstructor
public class ToolUsability {

    private static final String FREE_API = "free-api";

    private final ClientManifestService clientManifest;

    public boolean isPubliclyConfigured(ToolDefinition t) {
        if (t == null || Boolean.TRUE.equals(t.getIsDeleted())) return false;
        if (!Boolean.TRUE.equals(t.getActive())) return false;
        if (!Boolean.TRUE.equals(t.getEnabled())) return false;
        if (!Boolean.TRUE.equals(t.getPublished())) return false;
        if (Boolean.TRUE.equals(t.getArchived())) return false;
        if (t.getCategory() == null || t.getCategory().getStatus() == CategoryStatus.DISABLED)
            return false;
        if (t.getSubcategory() != null
                && t.getSubcategory().getStatus() == CategoryStatus.DISABLED) return false;
        if (t.getGroup() != null && t.getGroup().getStatus() == CategoryStatus.DISABLED)
            return false;
        if (t.getStatus() == null || !t.getStatus().isUsable()) return false;
        if (ToolStrategies.CLIENT_SIDE.equals(effectiveStrategy(t))) {
            return clientManifest.isAvailable(effectiveEngineCode(t));
        }
        return true;
    }

    public boolean isPubliclyVisibleAndUsable(ToolDefinition t) {
        return isPubliclyConfigured(t) && isEngineAvailable(t);
    }

    public boolean isEngineAvailable(ToolDefinition t) {
        String code = effectiveEngineCode(t);
        return switch (effectiveStrategy(t)) {
            case ToolStrategies.CLIENT_SIDE -> clientManifest.isAvailable(code);
            case ToolStrategies.SERVER_API -> FREE_API.equals(code);
            default -> false;
        };
    }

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

    public String effectiveStrategy(ToolDefinition t) {
        String s =
                t.getPresetOf() != null && t.getPresetOf().getStrategy() != null
                        ? t.getPresetOf().getStrategy()
                        : t.getStrategy();
        return s == null ? ToolStrategies.CLIENT_SIDE : s;
    }
}
