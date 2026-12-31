package com.shadowtools.features.engagement.feedback.service.impl;

import com.shadowtools.shared.dto.DateCount;
import static com.shadowtools.shared.constants.FeedbackConstants.MAX_RATING;
import static com.shadowtools.shared.constants.FeedbackConstants.MIN_RATING;
import static com.shadowtools.shared.utils.ReportingValues.countOrZero;
import static com.shadowtools.shared.utils.ReportingValues.toDate;

import com.shadowtools.enums.FeedbackStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.masterdata.component.CategoryLookup;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.features.engagement.feedback.dto.request.FeedbackCreateRequest;
import com.shadowtools.features.engagement.feedback.dto.filter.FeedbackFilterRequest;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackHistoryResponse;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackReceipt;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackResponse;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackStatsResponse;
import com.shadowtools.features.engagement.feedback.dto.request.FeedbackUpdateRequest;
import com.shadowtools.features.engagement.feedback.dto.response.ToolFeedbackCount;
import com.shadowtools.features.engagement.feedback.mapper.FeedbackMapper;
import com.shadowtools.features.engagement.feedback.models.ToolFeedback;
import com.shadowtools.features.engagement.feedback.repository.ToolFeedbackHistoryRepository;
import com.shadowtools.features.engagement.feedback.repository.ToolFeedbackRepository;
import com.shadowtools.features.engagement.feedback.service.FeedbackService;
import com.shadowtools.features.engagement.feedback.specification.FeedbackSpecification;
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
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/** Handles feedback submission, moderation and reporting. */
@Service
@RequiredArgsConstructor
@Slf4j
public class FeedbackServiceImpl implements FeedbackService {

    private final ToolFeedbackRepository feedbackRepository;
    private final ToolFeedbackHistoryRepository historyRepository;
    private final CategoryLookup categoryLookup;
    private final FeedbackMapper feedbackMapper;
    private final PaginationMapper paginationMapper;
    private final SecurityUtils securityUtils;

    @Override
    @Transactional
    public FeedbackReceipt submit(FeedbackCreateRequest r) {
        if (r.getWebsite() != null && !r.getWebsite().isBlank()) {
            // Honeypot filled in: answer like a success so bots learn nothing, store nothing.
            log.info("Feedback honeypot triggered for tool={}", r.getToolSlug());
            return new FeedbackReceipt(UUID.randomUUID(), LocalDateTime.now());
        }
        ToolDefinition tool =
                categoryLookup.firstBySlug(r.getToolSlug()).orElseThrow(CategoryLookup::toolNotFound);
        ToolFeedback f = feedbackMapper.toEntity(r);
        f.setToolSlug(tool.getSlug());
        f.setToolName(tool.getName());
        securityUtils
                .getCurrentUserOptional()
                .ifPresent(
                        u -> {
                            f.setUserId(u.getId());
                            if (f.getContactEmail() == null) f.setContactEmail(u.getEmail());
                        });
        ToolFeedback saved = feedbackRepository.save(f);
        historyRepository.save(
                feedbackMapper.toHistoryEntity(
                        saved.getId(), null, FeedbackStatus.PENDING, null, "visitor"));
        return feedbackMapper.toReceipt(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<FeedbackResponse> getAll(FeedbackFilterRequest filter) {
        Page<ToolFeedback> page =
                feedbackRepository.findAll(
                        FeedbackSpecification.filter(filter),
                        PaginationUtils.createPageable(filter));
        return paginationMapper.toPaginationResponse(
                page, list -> list.stream().map(feedbackMapper::toResponse).toList());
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
        feedbackMapper.updateEntity(r, f);
        // every saved review (status or note change) is one history step
        if (before != r.getStatus() || !Objects.equals(noteBefore, f.getAdminNote())) {
            historyRepository.save(
                    feedbackMapper.toHistoryEntity(
                            f.getId(),
                            before,
                            r.getStatus(),
                            f.getAdminNote(),
                            securityUtils.currentEmail()));
        }
        if (!Boolean.TRUE.equals(f.getIsRead())) {
            f.setIsRead(true);
            f.setReadAt(LocalDateTime.now());
        }
        if (before != r.getStatus()) {
            f.setResolvedAt(r.getStatus() == FeedbackStatus.PENDING ? null : LocalDateTime.now());
        }
        return feedbackMapper.toResponse(feedbackRepository.save(f));
    }

    @Override
    @Transactional(readOnly = true)
    public List<FeedbackHistoryResponse> history(UUID id) {
        ToolFeedback f = find(id);
        List<FeedbackHistoryResponse> rows =
                new ArrayList<>(
                        historyRepository
                                .findByFeedbackIdAndIsDeletedFalseOrderByCreatedAtDesc(id)
                                .stream()
                                .map(feedbackMapper::toHistory)
                                .toList());
        // messages sent before history existed still show when they were received
        if (rows.stream().noneMatch(h -> h.getFromStatus() == null)) {
            rows.add(
                    new FeedbackHistoryResponse(
                            null, null, FeedbackStatus.PENDING, null, "visitor", f.getCreatedAt()));
        }
        return rows;
    }

    @Override
    @Transactional
    public FeedbackResponse delete(UUID id) {
        ToolFeedback f = find(id);
        f.softDelete(securityUtils.currentEmail());
        return feedbackMapper.toResponse(feedbackRepository.save(f));
    }

    @Override
    @Transactional(readOnly = true)
    public FeedbackStatsResponse stats() {
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (FeedbackStatus s : FeedbackStatus.values()) byStatus.put(s.name(), 0L);
        feedbackRepository
                .statusCounts()
                .forEach(row -> byStatus.put(row[0].toString(), countOrZero(row[1])));

        Double avg = null;
        long ratingCount = 0;
        List<Object[]> summary = feedbackRepository.ratingSummary();
        if (!summary.isEmpty() && summary.get(0)[0] != null) {
            avg = Math.round(((Number) summary.get(0)[0]).doubleValue() * 100.0) / 100.0;
            ratingCount = countOrZero(summary.get(0)[1]);
        }
        Map<Integer, Long> ratings = new LinkedHashMap<>();
        for (int i = MIN_RATING; i <= MAX_RATING; i++) ratings.put(i, 0L);
        feedbackRepository
                .ratingCounts()
                .forEach(row -> ratings.put(((Number) row[0]).intValue(), countOrZero(row[1])));

        return new FeedbackStatsResponse(
                feedbackRepository.countByIsDeletedFalse(),
                feedbackRepository.countByIsDeletedFalseAndIsReadFalse(),
                byStatus,
                avg,
                ratingCount,
                ratings,
                daily(30),
                feedbackRepository.topTools(PageRequest.of(0, 8)).stream()
                        .map(
                                row ->
                                        new ToolFeedbackCount(
                                                (String) row[0],
                                                (String) row[1],
                                                countOrZero(row[2]),
                                                row[3] == null
                                                        ? null
                                                        : Math.round(
                                                                        ((Number) row[3])
                                                                                        .doubleValue()
                                                                                * 10.0)
                                                                / 10.0))
                        .toList(),
                feedbackRepository.findTop5ByIsDeletedFalseOrderByCreatedAtDesc().stream()
                        .map(feedbackMapper::toResponse)
                        .toList());
    }

    @Override
    @Transactional(readOnly = true)
    public long unreadCount() {
        return feedbackRepository.countByIsDeletedFalseAndIsReadFalse();
    }

    /** One entry per day for the last {@code days} days (oldest first), zero-filled. */
    private List<DateCount> daily(int days) {
        LocalDate today = LocalDate.now();
        LocalDate start = today.minusDays(days - 1L);
        Map<LocalDate, Long> counts = new HashMap<>();
        feedbackRepository
                .dailyCounts(start.atStartOfDay())
                .forEach(row -> counts.put(toDate(row[0]), countOrZero(row[1])));
        List<DateCount> out = new ArrayList<>(days);
        for (LocalDate d = start; !d.isAfter(today); d = d.plusDays(1))
            out.add(new DateCount(d.toString(), counts.getOrDefault(d, 0L)));
        return out;
    }

    private ToolFeedback find(UUID id) {
        return feedbackRepository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> BusinessException.notFound("Feedback not found"));
    }
}
