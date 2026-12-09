package com.shadowtools.features.admin.service.impl;

import com.shadowtools.enums.JobStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.dto.AdminDtos.DashboardResponse;
import com.shadowtools.features.admin.service.AdminService;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.catalog.dto.CatalogDtos.AdminToolPreviewResponse;
import com.shadowtools.features.catalog.dto.CatalogDtos.ToolDetail;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.service.CatalogService;
import com.shadowtools.features.catalog.service.ToolContentService;
import com.shadowtools.features.catalog.service.ToolUsability;
import com.shadowtools.features.jobs.repository.ProcessingJobRepository;
import com.shadowtools.features.jobs.service.WorkerClient;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminServiceImpl implements AdminService {

    private final CatalogService catalogService;
    private final ToolContentService toolContentService;
    private final ToolUsability toolUsability;
    private final ToolDefinitionRepository toolRepository;
    private final ProcessingJobRepository jobRepository;
    private final UserRepository userRepository;
    private final WorkerClient workerClient;

    @Override
    public DashboardResponse dashboard() {
        LocalDateTime week = LocalDateTime.now().minusDays(7);
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (JobStatus s : JobStatus.values()) byStatus.put(s.name(), 0L);
        jobRepository.statusCounts(week).forEach(r -> byStatus.put(r[0].toString(), ((Number) r[1]).longValue()));
        List<Map<String, Object>> top = new ArrayList<>();
        jobRepository.topTools(week, PageRequest.of(0, 10)).forEach(r -> top.add(Map.of("tool", r[0], "jobs", ((Number) r[1]).longValue())));
        Map<String, Long> toolStatus = new LinkedHashMap<>();
        toolRepository.findAllActive().forEach(t -> toolStatus.merge(t.getStatus().name(), 1L, Long::sum));
        Map<String, Boolean> worker = workerClient.availableTools();
        return new DashboardResponse(userRepository.countByIsDeletedFalse(), jobRepository.countByCreatedAtAfter(LocalDateTime.now().minusHours(24)),
                byStatus, top, toolStatus, worker, !worker.isEmpty());
    }

    @Override
    public AdminToolPreviewResponse previewTool(String slug, String locale) {
        ToolDetail detail = catalogService.getToolForAdmin(slug, locale);
        var content = toolContentService.getPreviewContent(slug);
        ToolDefinition def = toolRepository.findBySlug(slug).stream().filter(x -> !Boolean.TRUE.equals(x.getIsDeleted())).findFirst()
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        return new AdminToolPreviewResponse(detail, toolUsability.isEngineAvailable(def), toolUsability.isPubliclyVisibleAndUsable(def),
                toolUsability.effectiveEngineCode(def), toolUsability.effectiveStrategy(def), content, catalogService.getToolTranslations(def.getId()));
    }

}
