package com.shadowtools.features.engagement.usage.component;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.features.catalog.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.masterdata.specification.ToolSpecification;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Optional;

/** Finds the tool a usage record belongs to, by slug. */
@Component
@RequiredArgsConstructor
public class UsageToolResolver {

    private final ToolDefinitionRepository toolRepository;

    /** The slug as stored: trimmed and lower case. */
    public static String normalize(String slug) {
        return slug == null ? "" : slug.trim().toLowerCase(Locale.ROOT);
    }

    /**
     * A tool visitors can open (or, for staff, any tool that is not deleted, so previews of
     * unpublished tools can be logged as test rows).
     */
    @Transactional(readOnly = true)
    public Optional<ToolDefinition> find(String slug, boolean staff) {
        return toolRepository.findBySlug(normalize(slug)).stream()
                .filter(t -> !Boolean.TRUE.equals(t.getIsDeleted()))
                .filter(t -> staff || openable(t))
                .findFirst();
    }

    /** Same lookup for the admin API: unknown tools are a 404. */
    @Transactional(readOnly = true)
    public ToolDefinition require(String slug) {
        return find(slug, true)
                .orElseThrow(() -> BusinessException.notFound("Tool not found: " + slug));
    }

    private boolean openable(ToolDefinition t) {
        return Boolean.TRUE.equals(t.getActive())
                && Boolean.TRUE.equals(t.getEnabled())
                && Boolean.TRUE.equals(t.getPublished())
                && !Boolean.TRUE.equals(t.getArchived())
                && ToolSpecification.USABLE.contains(t.getStatus())
                && t.getCategory().getStatus() != CategoryStatus.DISABLED;
    }
}
