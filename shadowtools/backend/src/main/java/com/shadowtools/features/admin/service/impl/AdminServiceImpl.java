package com.shadowtools.features.admin.service.impl;

import static com.shadowtools.shared.utils.ReportingValues.countOrZero;
import static com.shadowtools.shared.utils.ReportingValues.toDate;

import com.shadowtools.features.catalog.component.CatalogLookup;
import com.shadowtools.enums.JobStatus;
import com.shadowtools.features.admin.dto.AdminDtos.CountDay;
import com.shadowtools.features.admin.dto.AdminDtos.DashboardResponse;
import com.shadowtools.features.admin.dto.AdminDtos.FeedbackSummary;
import com.shadowtools.features.admin.dto.AdminDtos.JobsDay;
import com.shadowtools.features.feedback.dto.FeedbackDtos.FeedbackStatsResponse;
import com.shadowtools.features.feedback.service.FeedbackService;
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

    private static final int DASHBOARD_WINDOW_DAYS = 7;
    private static final int TOP_TOOL_LIMIT = 10;
    private static final int SIGNUP_WINDOW_DAYS = 30;
    private static final int DAILY_JOB_WINDOW_DAYS = 14;
    private static final int RECENT_JOB_WINDOW_HOURS = 24;

    private final CatalogService catalogService;
    private final ToolContentService toolContentService;
    private final ToolUsability toolUsability;
    private final CatalogLookup catalogLookup;
    private final ToolDefinitionRepository toolRepository;
    private final ProcessingJobRepository jobRepository;
    private final UserRepository userRepository;
    private final WorkerClient workerClient;
    private final FeedbackService feedbackService;

    @Override
    public DashboardResponse dashboard() {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime week = now.minusDays(DASHBOARD_WINDOW_DAYS);
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (JobStatus s : JobStatus.values()) byStatus.put(s.name(), 0L);
        jobRepository
                .statusCounts(week)
                .forEach(r -> byStatus.put(r[0].toString(), ((Number) r[1]).longValue()));
        List<Map<String, Object>> top = new ArrayList<>();
        jobRepository
                .topTools(week, PageRequest.of(0, TOP_TOOL_LIMIT))
                .forEach(r -> top.add(Map.of("tool", r[0], "jobs", ((Number) r[1]).longValue())));
        Map<String, Long> toolStatus = new LinkedHashMap<>();
        toolRepository
                .findAllActive()
                .forEach(t -> toolStatus.merge(t.getStatus().name(), 1L, Long::sum));
        Map<String, Boolean> worker = workerClient.availableTools();

        Long avgMs = null;
        List<Object[]> dur = jobRepository.durationSummary(week);
        if (!dur.isEmpty() && dur.get(0)[0] != null)
            avgMs = Math.round(((Number) dur.get(0)[0]).doubleValue());
        long inBytes = 0, inFiles = 0;
        List<Object[]> in = jobRepository.inputSummary(week);
        if (!in.isEmpty()) {
            inBytes = countOrZero(in.get(0)[0]);
            inFiles = countOrZero(in.get(0)[1]);
        }
        FeedbackStatsResponse fb = feedbackService.stats();
        List<CountDay> feedbackDaily =
                fb.getDaily30d().stream()
                        .map(d -> new CountDay(d.getDate(), d.getCount()))
                        .toList();

        return new DashboardResponse(
                userRepository.countByIsDeletedFalse(),
                userRepository.countByIsDeletedFalseAndCreatedAtAfter(
                        now.minusDays(SIGNUP_WINDOW_DAYS)),
                jobRepository.countByCreatedAtAfter(now.minusHours(RECENT_JOB_WINDOW_HOURS)),
                byStatus,
                top,
                toolStatus,
                worker,
                !worker.isEmpty(),
                jobsDaily(DAILY_JOB_WINDOW_DAYS),
                countDaily(
                        userRepository.dailySignups(
                                LocalDate.now().minusDays(SIGNUP_WINDOW_DAYS - 1L).atStartOfDay()),
                        SIGNUP_WINDOW_DAYS),
                feedbackDaily,
                avgMs,
                inBytes,
                inFiles,
                new FeedbackSummary(
                        fb.getTotal(),
                        fb.getUnread(),
                        fb.getByStatus().getOrDefault("PENDING", 0L),
                        fb.getAvgRating()));
    }

    /**
     * Last {@code days} days (oldest first), zero-filled, jobs split into completed / failed /
     * other.
     */
    private List<JobsDay> jobsDaily(int days) {
        LocalDate start = LocalDate.now().minusDays(days - 1L);
        Map<LocalDate, long[]> m = new HashMap<>();
        for (Object[] r : jobRepository.dailyStatusCounts(start.atStartOfDay())) {
            long[] a = m.computeIfAbsent(toDate(r[0]), k -> new long[3]);
            String status = r[1].toString();
            // EXPIRED = a completed job whose result file was cleaned up, so it counts as completed
            int idx =
                    "COMPLETED".equals(status) || "EXPIRED".equals(status)
                            ? 0
                            : "FAILED".equals(status) ? 1 : 2;
            a[idx] += countOrZero(r[2]);
        }
        List<JobsDay> out = new ArrayList<>(days);
        for (LocalDate d = start; !d.isAfter(LocalDate.now()); d = d.plusDays(1)) {
            long[] a = m.getOrDefault(d, new long[3]);
            out.add(new JobsDay(d.toString(), a[0], a[1], a[2]));
        }
        return out;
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
