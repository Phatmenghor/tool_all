package com.shadowtools.features.catalog.masterdata.service.impl;

import com.shadowtools.shared.dto.DateCount;
import static com.shadowtools.shared.utils.ReportingValues.countOrZero;
import static com.shadowtools.shared.utils.ReportingValues.toDate;

import com.shadowtools.features.catalog.masterdata.component.CategoryLookup;
import com.shadowtools.features.catalog.masterdata.dto.response.DashboardResponse;
import com.shadowtools.features.catalog.masterdata.dto.response.FeedbackSummary;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackStatsResponse;
import com.shadowtools.features.engagement.feedback.service.FeedbackService;
import com.shadowtools.features.catalog.masterdata.service.AdminService;
import com.shadowtools.features.identity.auth.repository.UserRepository;
import com.shadowtools.features.catalog.masterdata.dto.response.AdminToolPreviewResponse;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolDetail;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.features.catalog.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.masterdata.service.CategoryService;
import com.shadowtools.features.catalog.masterdata.service.ToolContentService;
import com.shadowtools.features.catalog.masterdata.component.ToolUsability;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Builds administrator dashboard metrics and tool previews. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminServiceImpl implements AdminService {

    private final CategoryService categoryService;
    private final ToolContentService toolContentService;
    private final ToolUsability toolUsability;
    private final CategoryLookup categoryLookup;
    private final ToolDefinitionRepository toolRepository;
    private final UserRepository userRepository;
    private final FeedbackService feedbackService;

    @Override
    public DashboardResponse dashboard() {
        LocalDateTime now = LocalDateTime.now();
        Map<String, Long> toolStatus = new LinkedHashMap<>();
        toolRepository
                .countActiveByStatus()
                .forEach(r -> toolStatus.put(r[0].toString(), countOrZero(r[1])));

        FeedbackStatsResponse fb = feedbackService.stats();

        return new DashboardResponse(
                userRepository.countByIsDeletedFalse(),
                userRepository.countByIsDeletedFalseAndCreatedAtAfter(now.minusDays(30)),
                toolStatus,
                countDaily(
                        userRepository.dailySignups(LocalDate.now().minusDays(29).atStartOfDay()),
                        30),
                fb.getDaily30d(),
                new FeedbackSummary(
                        fb.getTotal(),
                        fb.getUnread(),
                        fb.getByStatus().getOrDefault("PENDING", 0L),
                        fb.getAvgRating()));
    }

    private static List<DateCount> countDaily(List<Object[]> rows, int days) {
        LocalDate start = LocalDate.now().minusDays(days - 1L);
        Map<LocalDate, Long> m = new HashMap<>();
        rows.forEach(r -> m.put(toDate(r[0]), countOrZero(r[1])));
        List<DateCount> out = new ArrayList<>(days);
        for (LocalDate d = start; !d.isAfter(LocalDate.now()); d = d.plusDays(1))
            out.add(new DateCount(d.toString(), m.getOrDefault(d, 0L)));
        return out;
    }

    @Override
    public AdminToolPreviewResponse previewTool(String slug, String locale) {
        ToolDetail detail = categoryService.getToolForAdmin(slug, locale);
        var content = toolContentService.getPreviewContent(slug);
        ToolDefinition def = categoryLookup.requirePreviewTool(slug);
        return new AdminToolPreviewResponse(
                detail,
                toolUsability.isEngineAvailable(def),
                toolUsability.isPubliclyVisibleAndUsable(def),
                toolUsability.effectiveEngineCode(def),
                toolUsability.effectiveStrategy(def),
                content,
                categoryService.getToolTranslations(def.getId()));
    }
}
