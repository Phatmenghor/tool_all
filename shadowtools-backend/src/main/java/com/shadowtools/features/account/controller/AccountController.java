package com.shadowtools.features.account.controller;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.account.models.FavoriteTool;
import com.shadowtools.features.account.repository.FavoriteToolRepository;
import com.shadowtools.features.catalog.dto.CatalogDtos.ToolSummary;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.service.ToolUsability;
import com.shadowtools.features.jobs.dto.JobDtos.JobFilterRequest;
import com.shadowtools.features.jobs.dto.JobDtos.JobResponse;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.features.jobs.service.WorkerClient;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Signed-in user's own data: saved tools and processing history. */
@RestController
@RequestMapping("/api/v1/account")
@RequiredArgsConstructor
@Validated
public class AccountController {

    private final FavoriteToolRepository favoriteRepository;
    private final ToolDefinitionRepository toolRepository;
    private final JobService jobService;
    private final SecurityUtils securityUtils;
    private final PaginationMapper paginationMapper;
    private final WorkerClient workerClient;
    private final ToolUsability toolUsability;

    private ToolSummary toSummary(ToolDefinition t, Map<String, Boolean> avail) {
        return new ToolSummary(t.getId(), t.getCode(), t.getName(), t.getSlug(),
                t.getCategory().getSlug(), t.getCategory().getName(), t.getCategory().getIcon(),
                t.getShortDescription(), toolUsability.effectiveStrategy(t), toolUsability.effectiveEngineCode(t),
                t.getStatus(), toolUsability.isPubliclyVisibleAndUsable(t, avail),
                null, null, null, null);
    }

    @GetMapping("/favorites")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<ToolSummary>>> favorites() {
        Map<String, Boolean> avail = workerClient.availableTools();
        List<ToolSummary> tools = favoriteRepository.findByUserIdOrderByCreatedAtDesc(securityUtils.getCurrentUser().getId())
                .stream()
                .map(f -> toSummary(f.getTool(), avail))
                .toList();
        return ResponseEntity.ok(ApiResponse.success("Favorites retrieved successfully", tools));
    }

    @PutMapping("/favorites/{toolId}")
    @Transactional
    public ResponseEntity<ApiResponse<ToolSummary>> addFavorite(@PathVariable UUID toolId) {
        UUID uid = securityUtils.getCurrentUser().getId();
        ToolDefinition tool = toolRepository.findByIdAndIsDeletedFalse(toolId).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        if (!favoriteRepository.existsByUserIdAndToolId(uid, toolId)) {
            FavoriteTool f = new FavoriteTool();
            f.setUserId(uid);
            f.setTool(tool);
            favoriteRepository.save(f);
        }
        return ResponseEntity.ok(ApiResponse.success("Added to favorites", toSummary(tool, workerClient.availableTools())));
    }

    @DeleteMapping("/favorites/{toolId}")
    @Transactional
    public ResponseEntity<ApiResponse<Void>> removeFavorite(@PathVariable UUID toolId) {
        favoriteRepository.findByUserIdAndToolId(securityUtils.getCurrentUser().getId(), toolId).ifPresent(favoriteRepository::delete);
        return ResponseEntity.ok(ApiResponse.success("Removed from favorites"));
    }

    /** Processing history (metadata only: result files are deleted after a short retention window). */
    @PostMapping("/jobs/all")
    public ResponseEntity<ApiResponse<PaginationResponse<JobResponse>>> jobs(@Valid @RequestBody JobFilterRequest filter) {
        return ResponseEntity.ok(ApiResponse.success("Processing history retrieved successfully", jobService.myJobs(filter)));
    }
}
