package com.shadowtools.features.catalog.masterdata.component;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.features.catalog.masterdata.dto.ToolCountRow;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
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
        if (!Boolean.TRUE.equals(t.getActive()) || t.getCategory() == null) return false;
        return isConfigured(
                t.getEnabled(),
                t.getPublished(),
                t.getArchived(),
                t.getCategory().getStatus(),
                t.getSubcategory() == null ? null : t.getSubcategory().getStatus(),
                t.getStatus(),
                effectiveStrategy(t),
                effectiveEngineCode(t));
    }

    /** Same rule for a counting row; the query has already dropped deleted and inactive tools. */
    public boolean isPubliclyConfigured(ToolCountRow r) {
        boolean preset = r.presetId() != null;
        return isConfigured(
                r.enabled(),
                r.published(),
                r.archived(),
                r.categoryStatus(),
                r.subcategoryStatus(),
                r.status(),
                strategy(r.presetStrategy(), r.strategy()),
                preset
                        ? engineCode(r.presetEngineCode(), r.presetSlug())
                        : engineCode(r.engineCode(), r.slug()));
    }

    private boolean isConfigured(
            Boolean enabled,
            Boolean published,
            Boolean archived,
            CategoryStatus category,
            CategoryStatus subcategory,
            ToolStatus status,
            String strategy,
            String engineCode) {
        if (!Boolean.TRUE.equals(enabled) || !Boolean.TRUE.equals(published)) return false;
        if (Boolean.TRUE.equals(archived)) return false;
        if (category == CategoryStatus.DISABLED || subcategory == CategoryStatus.DISABLED)
            return false;
        if (status == null || !status.isUsable()) return false;
        if (ToolStrategies.CLIENT_SIDE.equals(strategy)) return clientManifest.isAvailable(engineCode);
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
        ToolDefinition source = t.getPresetOf() != null ? t.getPresetOf() : t;
        return engineCode(source.getEngineCode(), source.getSlug());
    }

    public String effectiveStrategy(ToolDefinition t) {
        return strategy(
                t.getPresetOf() == null ? null : t.getPresetOf().getStrategy(), t.getStrategy());
    }

    private static String engineCode(String engineCode, String slug) {
        return engineCode != null && !engineCode.isBlank() ? engineCode : slug;
    }

    private static String strategy(String presetStrategy, String own) {
        String s = presetStrategy != null ? presetStrategy : own;
        return s == null ? ToolStrategies.CLIENT_SIDE : s;
    }
}
