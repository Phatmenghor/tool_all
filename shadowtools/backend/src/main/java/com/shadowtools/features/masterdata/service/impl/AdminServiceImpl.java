package com.shadowtools.features.masterdata.service.impl;

import static com.shadowtools.shared.utils.ReportingValues.countOrZero;
import static com.shadowtools.shared.utils.ReportingValues.toDate;

import com.shadowtools.features.masterdata.component.CatalogLookup;
import com.shadowtools.features.masterdata.dto.response.CountDay;
import com.shadowtools.features.masterdata.dto.response.DashboardResponse;
import com.shadowtools.features.masterdata.dto.response.FeedbackSummary;
import com.shadowtools.features.feedback.dto.response.FeedbackStatsResponse;
import com.shadowtools.features.feedback.service.FeedbackService;
import com.shadowtools.features.masterdata.service.AdminService;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.masterdata.dto.response.AdminToolPreviewResponse;
import com.shadowtools.features.masterdata.dto.response.ToolDetail;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.masterdata.service.CatalogService;
import com.shadowtools.features.masterdata.service.ToolContentService;
import com.shadowtools.features.masterdata.component.ToolUsability;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Builds administrator dashboard metrics and tool previews. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AdminServiceImpl implements AdminService {

    private final CatalogService catalogService;
    private final ToolContentService toolContentService;
    private final ToolUsability toolUsability;
    private final CatalogLookup catalogLookup;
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
        List<CountDay> feedbackDaily =
                fb.getDaily30d().stream()
                        .map(d -> new CountDay(d.getDate(), d.getCount()))
                        .toList();

        return new DashboardResponse(
                userRepository.countByIsDeletedFalse(),
                userRepository.countByIsDeletedFalseAndCreatedAtAfter(now.minusDays(30)),
                toolStatus,
                countDaily(
                        userRepository.dailySignups(LocalDate.now().minusDays(29).atStartOfDay()),
                        30),
                feedbackDaily,
                new FeedbackSummary(
                        fb.getTotal(),
                        fb.getUnread(),
                        fb.getByStatus().getOrDefault("PENDING", 0L),
                        fb.getAvgRating()));
    }

    private static List<CountDay> countDaily(List<Object[]> rows, int days) {
        LocalDate start = LocalDate.now().minusDays(days - 1L);
        Map<LocalDate, Long> m = new HashMap<>();
        rows.forEach(r -> m.put(toDate(r[0]), countOrZero(r[1])));
        List<CountDay> out = new ArrayList<>(days);
        for (LocalDate d = start; !d.isAfter(LocalDate.now()); d = d.plusDays(1))
            out.add(new CountDay(d.toString(), m.getOrDefault(d, 0L)));
        return out;
    }

    @Override
    public AdminToolPreviewResponse previewTool(String slug, String locale) {
        ToolDetail detail = catalogService.getToolForAdmin(slug, locale);
        var content = toolContentService.getPreviewContent(slug);
        ToolDefinition def = catalogLookup.requirePreviewTool(slug);
        return new AdminToolPreviewResponse(
                detail,
                toolUsability.isEngineAvailable(def),
                toolUsability.isPubliclyVisibleAndUsable(def),
                toolUsability.effectiveEngineCode(def),
                toolUsability.effectiveStrategy(def),
                content,
                catalogService.getToolTranslations(def.getId()));
    }
}
