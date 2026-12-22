package com.shadowtools.features.masterdata.service.impl;

import com.shadowtools.features.masterdata.mapper.CatalogMapper;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.models.FavoriteTool;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.repository.FavoriteToolRepository;
import com.shadowtools.features.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.masterdata.service.FavoriteService;
import com.shadowtools.security.SecurityUtils;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Manages saved tools for the signed-in account. */
@Service
@RequiredArgsConstructor
@Transactional
public class FavoriteServiceImpl implements FavoriteService {

    private final FavoriteToolRepository favoriteRepository;
    private final ToolDefinitionRepository toolRepository;
    private final SecurityUtils securityUtils;
    private final CatalogMapper catalogMapper;

    @Override
    @Transactional(readOnly = true)
    public List<ToolSummary> list() {
        return favoriteRepository
                .findByUserIdOrderByCreatedAtDesc(securityUtils.currentUserId())
                .stream()
                .map(f -> catalogMapper.toSummary(f.getTool(), false, null, null))
                .toList();
    }

    @Override
    public ToolSummary add(UUID toolId) {
        UUID uid = securityUtils.currentUserId();
        ToolDefinition tool =
                toolRepository
                        .findByIdAndIsDeletedFalse(toolId)
                        .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        if (!favoriteRepository.existsByUserIdAndToolId(uid, toolId)) {
            FavoriteTool f = new FavoriteTool();
            f.setUserId(uid);
            f.setTool(tool);
            favoriteRepository.save(f);
        }
        return catalogMapper.toSummary(tool, false, null, null);
    }

    @Override
    public void remove(UUID toolId) {
        favoriteRepository
                .findByUserIdAndToolId(securityUtils.currentUserId(), toolId)
                .ifPresent(favoriteRepository::delete);
    }
}
