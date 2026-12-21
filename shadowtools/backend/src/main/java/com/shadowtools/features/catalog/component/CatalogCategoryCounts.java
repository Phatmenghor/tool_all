package com.shadowtools.features.catalog.component;

import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.service.ToolUsability;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Counts active and publicly configured tools by category. */
@Component
@RequiredArgsConstructor
public class CatalogCategoryCounts {

    private final ToolDefinitionRepository toolRepository;
    private final ToolUsability toolUsability;

    /** Loads counts indexed by category ID, with active first and publicly configured second. */
    public Map<UUID, int[]> load() {
        Map<UUID, int[]> m = new HashMap<>();
        for (ToolDefinition t : toolRepository.findAllActive()) {
            int[] arr = m.computeIfAbsent(t.getCategory().getId(), k -> new int[] {0, 0});
            arr[0]++;
            if (toolUsability.isPubliclyConfigured(t)) {
                arr[1]++;
            }
        }
        return m;
    }
}
