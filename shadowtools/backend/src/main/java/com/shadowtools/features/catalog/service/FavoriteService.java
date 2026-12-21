package com.shadowtools.features.catalog.service;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.models.FavoriteTool;
import com.shadowtools.features.catalog.repository.FavoriteToolRepository;
import com.shadowtools.features.catalog.dto.CatalogDtos.ToolSummary;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.jobs.service.WorkerClient;
import com.shadowtools.security.SecurityUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** The signed-in user's favorite tools. */
public interface FavoriteService {

    List<ToolSummary> list();

    /** Idempotent: adding a tool that is already a favorite just returns it. */
    ToolSummary add(UUID toolId);

    void remove(UUID toolId);
}
