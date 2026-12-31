package com.shadowtools.features.catalog.masterdata.component;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.features.catalog.masterdata.repository.ToolDefinitionRepository;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Resolves tool records consistently across category consumers. */
@Component
@RequiredArgsConstructor
public class CategoryLookup {

    private final ToolDefinitionRepository toolRepository;

    /** Returns the first repository match, leaving visibility checks to the caller. */
    public Optional<ToolDefinition> firstBySlug(String slug) {
        return toolRepository.findBySlug(slug).stream().findFirst();
    }

    /** Finds the first non-deleted tool for staff previews, including unpublished tools. */
    public ToolDefinition requirePreviewTool(String slug) {
        return toolRepository.findBySlug(slug).stream()
                .filter(tool -> !Boolean.TRUE.equals(tool.getIsDeleted()))
                .findFirst()
                .orElseThrow(CategoryLookup::toolNotFound);
    }

    /** Finds a tool by ID while excluding soft-deleted rows. */
    public ToolDefinition requireTool(UUID id) {
        return toolRepository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(CategoryLookup::toolNotFound);
    }

    /** Creates the category's public missing-tool error. */
    public static BusinessException toolNotFound() {
        return BusinessException.notFound("Tool not found");
    }
}
