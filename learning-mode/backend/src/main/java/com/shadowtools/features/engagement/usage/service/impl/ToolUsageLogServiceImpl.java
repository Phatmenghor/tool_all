package com.shadowtools.features.engagement.usage.service.impl;

import com.shadowtools.enums.UsageSource;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.identity.auth.models.User;
import com.shadowtools.features.identity.auth.repository.UserRepository;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.features.engagement.usage.component.UsageToolResolver;
import com.shadowtools.features.engagement.usage.dto.filter.ToolUsageFilterRequest;
import com.shadowtools.features.engagement.usage.dto.request.UsageCreateRequest;
import com.shadowtools.features.engagement.usage.dto.request.UsageUpdateRequest;
import com.shadowtools.features.engagement.usage.dto.response.ToolUsageLogResponse;
import com.shadowtools.features.engagement.usage.mapper.ToolUsageMapper;
import com.shadowtools.features.engagement.usage.models.ToolUsageLog;
import com.shadowtools.features.engagement.usage.repository.ToolUsageLogRepository;
import com.shadowtools.features.engagement.usage.service.ToolUsageLogService;
import com.shadowtools.features.engagement.usage.service.UsageStatsService;
import com.shadowtools.features.engagement.usage.specification.ToolUsageSpecification;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

/** Staff CRUD of usage records. */
@Service
@RequiredArgsConstructor
@Transactional
public class ToolUsageLogServiceImpl implements ToolUsageLogService {

    /** Sort names the admin may use, and the property each one means. */
    private static final Map<String, String> SORTS =
            Map.of(
                    "createdAt", "occurredAt",
                    "occurredAt", "occurredAt",
                    "toolSlug", "toolSlug",
                    "source", "source",
                    "test", "testRecord",
                    "userEmail", "user.email");

    private final ToolUsageLogRepository repository;
    private final UsageToolResolver resolver;
    private final UserRepository userRepository;
    private final ToolUsageMapper mapper;
    private final PaginationMapper paginationMapper;
    private final SecurityUtils security;
    private final UsageStatsService statsService;

    @Override
    public ToolUsageLogResponse create(UsageCreateRequest request) {
        ToolDefinition tool = resolver.require(request.getToolSlug());

        ToolUsageLog row = new ToolUsageLog();
        row.setTool(tool);
        row.setToolSlug(tool.getSlug());
        row.setOpenId("manual-" + UUID.randomUUID());
        row.setSource(request.getSource() == null ? UsageSource.MANUAL : request.getSource());
        row.setOccurredAt(
                request.getOccurredAt() == null ? LocalDateTime.now() : request.getOccurredAt());
        row.setTestRecord(Boolean.TRUE.equals(request.getTest()));

        // A signed-in visitor, or a guest.
        if (request.getUserId() != null) {
            row.setUser(requireUser(request.getUserId()));
        } else {
            row.setGuestKey(blankToNull(request.getGuestKey()));
        }

        ToolUsageLog saved = repository.save(row);
        afterChange(tool.getId());
        return mapper.toResponse(reload(saved.getId()));
    }

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<ToolUsageLogResponse> list(ToolUsageFilterRequest filter) {
        Page<ToolUsageLog> page =
                repository.findAll(ToolUsageSpecification.filter(filter), pageable(filter));
        return paginationMapper.toPaginationResponse(page, mapper::toResponses);
    }

    @Override
    public ToolUsageLogResponse update(UsageUpdateRequest request) {
        ToolUsageLog row = reload(request.getId());
        UUID oldToolId = row.getTool().getId();

        // A different tool.
        if (request.getToolSlug() != null && !request.getToolSlug().isBlank()) {
            ToolDefinition tool = resolver.require(request.getToolSlug());
            row.setTool(tool);
            row.setToolSlug(tool.getSlug());
        }

        // A different visitor: a user, or turned into a guest.
        if (request.getUserId() != null) {
            row.setUser(requireUser(request.getUserId()));
            row.setGuestKey(null);
        } else if (Boolean.TRUE.equals(request.getClearUser())) {
            row.setUser(null);
        }
        if (row.getUser() == null && request.getGuestKey() != null) {
            row.setGuestKey(blankToNull(request.getGuestKey()));
        }

        // The other plain fields.
        if (request.getSource() != null) row.setSource(request.getSource());
        if (request.getOccurredAt() != null) row.setOccurredAt(request.getOccurredAt());
        if (request.getTest() != null) row.setTestRecord(request.getTest());

        repository.saveAndFlush(row);
        afterChange(oldToolId);
        afterChange(row.getTool().getId());
        return mapper.toResponse(reload(row.getId()));
    }

    @Override
    public void delete(UUID id) {
        ToolUsageLog row = reload(id);
        row.softDelete(security.currentActor());
        repository.saveAndFlush(row);
        afterChange(row.getTool().getId());
    }

    // Loads one non-deleted record with its tool and user, or a 404.
    private ToolUsageLog reload(UUID id) {
        return repository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> BusinessException.notFound("Usage record not found"));
    }

    private User requireUser(UUID id) {
        return userRepository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> BusinessException.notFound("User not found"));
    }

    // Counters and public lists follow the real rows.
    private void afterChange(UUID toolId) {
        repository.resyncUseCount(toolId);
        statsService.evictPublicCache();
    }

    private static Pageable pageable(ToolUsageFilterRequest f) {
        String property = SORTS.get(f.getSortBy() == null ? "createdAt" : f.getSortBy());
        if (property == null)
            throw BusinessException.badRequest("Sort by one of: " + String.join(", ", new java.util.TreeSet<>(SORTS.keySet())));
        Sort.Direction direction =
                "ASC".equalsIgnoreCase(f.getSortDirection())
                        ? Sort.Direction.ASC
                        : Sort.Direction.DESC;
        int pageNo = f.getPageNo() == null || f.getPageNo() < 1 ? 1 : f.getPageNo();
        int pageSize = f.getPageSize() == null ? 15 : f.getPageSize();
        return PageRequest.of(
                pageNo - 1, pageSize, Sort.by(direction, property).and(Sort.by(direction, "id")));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
