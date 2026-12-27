package com.shadowtools.features.usage.service.impl;

import com.shadowtools.enums.UsageSource;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.usage.component.UsageToolResolver;
import com.shadowtools.features.usage.dto.filter.ToolUsageFilterRequest;
import com.shadowtools.features.usage.dto.request.UsageCreateRequest;
import com.shadowtools.features.usage.dto.request.UsageDeleteAllRequest;
import com.shadowtools.features.usage.dto.request.UsageExportRequest;
import com.shadowtools.features.usage.dto.request.UsageUpdateRequest;
import com.shadowtools.features.usage.dto.response.ToolUsageLogResponse;
import com.shadowtools.features.usage.dto.response.UsageDeleteAllResponse;
import com.shadowtools.features.usage.mapper.ToolUsageMapper;
import com.shadowtools.features.usage.models.ToolUsageLog;
import com.shadowtools.features.usage.repository.ToolUsageLogRepository;
import com.shadowtools.features.usage.service.ToolUsageLogService;
import com.shadowtools.features.usage.service.UsageStatsService;
import com.shadowtools.features.usage.specification.ToolUsageSpecification;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.criteria.JoinType;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.Writer;
import java.time.LocalDateTime;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Staff CRUD, bulk delete and CSV export of usage records. */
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

    private static final int EXPORT_CHUNK = 1000;
    private static final int DELETE_CHUNK = 500;
    private static final char BOM = '\uFEFF';

    @PersistenceContext
    private EntityManager entityManager;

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
    public ToolUsageLogResponse get(UUID id) {
        return mapper.toResponse(reload(id));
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

    @Override
    public UsageDeleteAllResponse deleteAll(UsageDeleteAllRequest request) {
        // A bulk delete with no filter wipes everything, so it has to be asked for twice.
        if (!Boolean.TRUE.equals(request.getConfirm()))
            throw BusinessException.badRequest("Set confirm to true to delete every match");

        Specification<ToolUsageLog> spec = ToolUsageSpecification.filter(request);
        String actor = security.currentActor();
        Set<UUID> tools = new LinkedHashSet<>();
        long deleted = 0;

        // Deleted rows leave the filter, so page 0 is always the next batch.
        while (true) {
            Page<ToolUsageLog> batch =
                    repository.findAll(
                            spec, PageRequest.of(0, DELETE_CHUNK, Sort.by(Sort.Direction.ASC, "id")));
            if (batch.isEmpty()) break;
            for (ToolUsageLog row : batch.getContent()) {
                row.softDelete(actor);
                tools.add(row.getTool().getId());
            }
            repository.saveAllAndFlush(batch.getContent());
            entityManager.clear();
            deleted += batch.getNumberOfElements();
        }

        tools.forEach(repository::resyncUseCount);
        statsService.evictPublicCache();
        return new UsageDeleteAllResponse(deleted);
    }

    @Override
    @Transactional(readOnly = true)
    public void exportCsv(UsageExportRequest request, Writer out) throws IOException {
        Specification<ToolUsageLog> spec = ToolUsageSpecification.filter(request);
        int max = request.getMaxRows() == null ? 50000 : request.getMaxRows();
        Sort sort = Sort.by(Sort.Direction.DESC, "occurredAt").and(Sort.by(Sort.Direction.DESC, "id"));

        out.write(BOM);
        out.write(
                "id,occurredAt,toolSlug,toolName,category,actor,userEmail,userName,guestKey,"
                        + "source,test,openId\r\n");

        // Chunk by chunk, so a large export never sits in memory.
        Specification<ToolUsageLog> exportSpec = spec.and((root, query, cb) -> {
            root.fetch("tool", JoinType.INNER).fetch("category", JoinType.INNER);
            root.fetch("user", JoinType.LEFT);
            return cb.conjunction();
        });
        int written = 0;
        Specification<ToolUsageLog> cursor = (root, query, cb) -> cb.conjunction();
        while (written < max) {
            int size = Math.min(EXPORT_CHUNK, max - written);
            var chunk = repository.findBy(exportSpec.and(cursor), q -> q.sortBy(sort).limit(size).all());
            if (chunk.isEmpty()) break;
            for (ToolUsageLog row : chunk) {
                ToolUsageLogResponse r = mapper.toResponse(row);
                out.write(
                        String.join(
                                ",",
                                cell(r.getId()),
                                cell(r.getOccurredAt()),
                                cell(r.getToolSlug()),
                                cell(r.getToolName()),
                                cell(r.getCategorySlug()),
                                cell(r.isGuest() ? "GUEST" : "REGISTERED"),
                                cell(r.getUserEmail()),
                                cell(r.getUserName()),
                                cell(r.getGuestKey()),
                                cell(r.getSource()),
                                cell(r.isTest()),
                                cell(r.getOpenId())));
                out.write("\r\n");
                written++;
            }
            ToolUsageLog last = chunk.getLast();
            LocalDateTime time = last.getOccurredAt();
            UUID id = last.getId();
            cursor = (root, query, cb) -> cb.or(
                    cb.lessThan(root.get("occurredAt"), time),
                    cb.and(cb.equal(root.get("occurredAt"), time), cb.lessThan(root.get("id"), id)));
            entityManager.clear();
            out.flush();
            if (chunk.size() < size) break;
        }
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

    /** One CSV cell: quoted, and a leading = + - @ is defused so spreadsheets do not run it. */
    static String cell(Object value) {
        if (value == null) return "";
        String text = value.toString();
        if (!text.isEmpty() && "=+-@\t\r".indexOf(text.charAt(0)) >= 0) text = "'" + text;
        return "\"" + text.replace("\"", "\"\"") + "\"";
    }
}
