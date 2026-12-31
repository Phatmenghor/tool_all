package com.shadowtools.features.catalog.masterdata.service.impl;

import com.shadowtools.features.catalog.masterdata.component.ToolUsability;
import com.shadowtools.features.catalog.masterdata.mapper.CategoryMapper;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.catalog.masterdata.models.FavoriteTool;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.features.catalog.masterdata.repository.FavoriteToolRepository;
import com.shadowtools.features.catalog.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.masterdata.service.FavoriteService;
import com.shadowtools.security.SecurityUtils;
import java.util.List;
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
    private final CategoryMapper categoryMapper;
    private final ToolUsability toolUsability;

    @Override
    @Transactional(readOnly = true)
    public List<ToolSummary> list() {
        return favoriteRepository
                .findVisibleFavorites(securityUtils.currentUserId())
                .stream()
                .map(FavoriteTool::getTool)
                .filter(toolUsability::isPubliclyVisibleAndUsable)
                .map(tool -> categoryMapper.toSummary(tool, false, null, null))
                .toList();
    }

    @Override
    public ToolSummary add(UUID toolId) {
        UUID uid = securityUtils.currentUserId();
        ToolDefinition tool =
                toolRepository
                        .findByIdAndIsDeletedFalse(toolId)
                        // A hidden tool must not be readable by guessing its id.
                        .filter(toolUsability::isPubliclyVisibleAndUsable)
                        .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        FavoriteTool favorite = favoriteRepository.findByUserIdAndToolId(uid, toolId)
                .orElseGet(() -> {
                    FavoriteTool created = new FavoriteTool();
                    created.setUserId(uid);
                    created.setTool(tool);
                    return created;
                });
        if (favorite.getId() == null || Boolean.TRUE.equals(favorite.getIsDeleted())) {
            favorite.restore();
            favoriteRepository.save(favorite);
        }
        return categoryMapper.toSummary(tool, false, null, null);
    }

    @Override
    public void remove(UUID toolId) {
        favoriteRepository
                .findByUserIdAndToolId(securityUtils.currentUserId(), toolId)
                .ifPresent(favoriteRepository::delete);
    }
}
