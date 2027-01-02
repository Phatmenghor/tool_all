package com.shadowtools.features.catalog.masterdata.service.impl;

import com.shadowtools.enums.ToolTestStatus;
import com.shadowtools.features.catalog.masterdata.component.CategoryLookup;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolTestStatusResponse;
import com.shadowtools.features.catalog.masterdata.models.ToolTestMark;
import com.shadowtools.features.catalog.masterdata.repository.ToolTestMarkRepository;
import com.shadowtools.features.catalog.masterdata.service.ToolTestMarkService;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ToolTestMarkServiceImpl implements ToolTestMarkService {

    private final ToolTestMarkRepository repository;
    private final CategoryLookup categoryLookup;

    @Override
    public Set<UUID> markedAmong(Collection<UUID> toolIds) {
        if (toolIds.isEmpty()) return Set.of();
        return repository.findByToolIdIn(toolIds).stream()
                .map(ToolTestMark::getToolId)
                .collect(Collectors.toSet());
    }

    @Override
    @Transactional
    public ToolTestStatusResponse set(UUID toolId, ToolTestStatus status) {
        categoryLookup.requireTool(toolId);
        boolean marked = repository.existsById(toolId);
        if (status == ToolTestStatus.SUCCESS && !marked) {
            repository.save(new ToolTestMark(toolId, LocalDateTime.now()));
        } else if (status == ToolTestStatus.PENDING && marked) {
            repository.deleteById(toolId);
        }
        return new ToolTestStatusResponse(toolId, status);
    }
}
