package com.shadowtools.features.feedback.service.impl;

import com.shadowtools.enums.FeedbackStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.service.AuditLogService;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.feedback.dto.FeedbackDtos.*;
import com.shadowtools.features.feedback.mapper.FeedbackMapper;
import com.shadowtools.features.feedback.models.ToolFeedback;
import com.shadowtools.features.feedback.models.ToolFeedbackHistory;
import com.shadowtools.features.feedback.repository.ToolFeedbackHistoryRepository;
import com.shadowtools.features.feedback.repository.ToolFeedbackRepository;
import com.shadowtools.features.feedback.service.FeedbackService;
import com.shadowtools.features.feedback.specification.FeedbackSpecification;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class FeedbackServiceImpl implements FeedbackService {

    private static final Set<String> SORTABLE = Set.of("createdAt", "status", "rating", "toolSlug", "updatedAt");

    private final ToolFeedbackRepository feedbackRepository;
    private final ToolFeedbackHistoryRepository historyRepository;
    private final ToolDefinitionRepository toolRepository;
    private final FeedbackMapper feedbackMapper;
    private final PaginationMapper paginationMapper;
    private final SecurityUtils securityUtils;
    private final AuditLogService auditLogService;

    @Override
    @Transactional
    public FeedbackReceipt submit(FeedbackCreateRequest r) {
        if (r.getWebsite() != null && !r.getWebsite().isBlank()) {
            // Honeypot filled in: answer like a success so bots learn nothing, store nothing.
            log.info("Feedback honeypot triggered for tool={}", r.getToolSlug());
            return new FeedbackReceipt(UUID.randomUUID(), LocalDateTime.now());
        }
        ToolDefinition tool = toolRepository.findBySlug(r.getToolSlug()).stream().findFirst()
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        ToolFeedback f = new ToolFeedback();
        f.setToolSlug(tool.getSlug());
        f.setToolName(tool.getName());
        f.setRating(r.getRating() == null ? null : r.getRating().shortValue());
        f.setMessage(r.getMessage().strip());
        f.setContactName(blankToNull(r.getContactName()));
        f.setContactEmail(blankToNull(r.getContactEmail()));
        f.setLocale(blankToNull(r.getLocale()));
        securityUtils.getCurrentUserOptional().ifPresent(u -> {
            f.setUserId(u.getId());
            if (f.getContactEmail() == null) f.setContactEmail(u.getEmail());
        });
        ToolFeedback saved = feedbackRepository.save(f);
        addHistory(saved.getId(), null, FeedbackStatus.PENDING, null, "visitor");
        return feedbackMapper.toReceipt(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<FeedbackResponse> getAll(FeedbackFilterRequest filter) {
        Page<ToolFeedback> page = feedbackRepository.findAll(
                FeedbackSpecification.filter(filter),
                PaginationUtils.createPageable(filter.getPageNo(), filter.getPageSize(), filter.getSortBy(), filter.getSortDirection(),
                        SORTABLE, "createdAt", "DESC"));
        return paginationMapper.toPaginationResponse(page, list -> list.stream().map(feedbackMapper::toResponse).toList());
    }

    @Override
    @Transactional
    public FeedbackResponse getById(UUID id) {
        ToolFeedback f = find(id);
        if (!Boolean.TRUE.equals(f.getIsRead())) {
            f.setIsRead(true);
            f.setReadAt(LocalDateTime.now());
        }
        return feedbackMapper.toResponse(f);
    }

    @Override
    @Transactional
    public FeedbackResponse update(UUID id, FeedbackUpdateRequest r) {
        ToolFeedback f = find(id);
        FeedbackStatus before = f.getStatus();
        String noteBefore = f.getAdminNote();
        f.setStatus(r.status());
        f.setAdminNote(blankToNull(r.adminNote()));
        // every saved review (status or note change) is one history step
        if (before != r.status() || !java.util.Objects.equals(noteBefore, f.getAdminNote())) {
            addHistory(f.getId(), before, r.status(), f.getAdminNote(), securityUtils.currentEmail());
        }
        if (!Boolean.TRUE.equals(f.getIsRead())) {
            f.setIsRead(true);
            f.setReadAt(LocalDateTime.now());
        }
        if (before != r.status()) {
            f.setResolvedAt(r.status() == FeedbackStatus.PENDING ? null : LocalDateTime.now());
            auditLogService.record(securityUtils.currentEmail(), "UPDATE", "FEEDBACK", f.getId().toString(),
                    "status " + before + " -> " + r.status() + " tool=" + f.getToolSlug());
        }
        return feedbackMapper.toResponse(feedbackRepository.save(f));
    }

    @Override
    @Transactional(readOnly = true)
    public List<FeedbackHistoryResponse> history(UUID id) {
        ToolFeedback f = find(id);
        List<FeedbackHistoryResponse> rows = new ArrayList<>(historyRepository.findByFeedbackIdAndIsDeletedFalseOrderByCreatedAtDesc(id).stream()
                .map(feedbackMapper::toHistory).toList());
        // messages sent before history existed still show when they were received
        if (rows.stream().noneMatch(h -> h.fromStatus() == null)) {
            rows.add(new FeedbackHistoryResponse(null, null, FeedbackStatus.PENDING, null, "visitor", f.getCreatedAt()));
        }
        return rows;
    }

    private void addHistory(UUID feedbackId, FeedbackStatus from, FeedbackStatus to, String note, String actor) {
        ToolFeedbackHistory h = new ToolFeedbackHistory();
        h.setFeedbackId(feedbackId);
        h.setFromStatus(from);
        h.setToStatus(to);
        h.setNote(note);
        h.setActor(actor);
        historyRepository.save(h);
    }

    @Override
    @Transactional
    public FeedbackResponse delete(UUID id) {
        ToolFeedback f = find(id);
        f.softDelete(securityUtils.currentEmail());
        auditLogService.record(securityUtils.currentEmail(), "DELETE", "FEEDBACK", f.getId().toString(), "tool=" + f.getToolSlug());
        return feedbackMapper.toResponse(feedbackRepository.save(f));
    }

    @Override
    @Transactional(readOnly = true)
    public FeedbackStatsResponse stats() {
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (FeedbackStatus s : FeedbackStatus.values()) byStatus.put(s.name(), 0L);
        feedbackRepository.statusCounts().forEach(row -> byStatus.put(row[0].toString(), num(row[1])));

        Double avg = null;
        long ratingCount = 0;
        List<Object[]> summary = feedbackRepository.ratingSummary();
        if (!summary.isEmpty() && summary.get(0)[0] != null) {
            avg = Math.round(((Number) summary.get(0)[0]).doubleValue() * 100.0) / 100.0;
            ratingCount = num(summary.get(0)[1]);
        }
        Map<Integer, Long> ratings = new LinkedHashMap<>();
        for (int i = 1; i <= 5; i++) ratings.put(i, 0L);
        feedbackRepository.ratingCounts().forEach(row -> ratings.put(((Number) row[0]).intValue(), num(row[1])));

        return new FeedbackStatsResponse(
                feedbackRepository.countByIsDeletedFalse(),
                feedbackRepository.countByIsDeletedFalseAndIsReadFalse(),
                byStatus, avg, ratingCount, ratings,
                daily(30),
                feedbackRepository.topTools(PageRequest.of(0, 8)).stream()
                        .map(row -> new ToolFeedbackCount((String) row[0], (String) row[1], num(row[2]),
                                row[3] == null ? null : Math.round(((Number) row[3]).doubleValue() * 10.0) / 10.0))
                        .toList(),
                feedbackRepository.findTop5ByIsDeletedFalseOrderByCreatedAtDesc().stream().map(feedbackMapper::toResponse).toList());
    }

    @Override
    @Transactional(readOnly = true)
    public long unreadCount() {
        return feedbackRepository.countByIsDeletedFalseAndIsReadFalse();
    }

    /** One entry per day for the last {@code days} days (oldest first), zero-filled. */
    private List<DailyCount> daily(int days) {
        LocalDate today = LocalDate.now();
        LocalDate start = today.minusDays(days - 1L);
        Map<LocalDate, Long> counts = new HashMap<>();
        feedbackRepository.dailyCounts(start.atStartOfDay()).forEach(row -> counts.put(toDate(row[0]), num(row[1])));
        List<DailyCount> out = new ArrayList<>(days);
        for (LocalDate d = start; !d.isAfter(today); d = d.plusDays(1)) out.add(new DailyCount(d.toString(), counts.getOrDefault(d, 0L)));
        return out;
    }

    static LocalDate toDate(Object v) {
        if (v instanceof java.sql.Date d) return d.toLocalDate();
        if (v instanceof LocalDate d) return d;
        if (v instanceof java.util.Date d) return new java.sql.Date(d.getTime()).toLocalDate();
        return LocalDate.parse(v.toString().substring(0, 10));
    }

    private ToolFeedback find(UUID id) {
        return feedbackRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Feedback not found"));
    }

    private static long num(Object v) {
        return v == null ? 0L : ((Number) v).longValue();
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }
}
