package com.shadowtools.features.admin.service.impl;

import com.shadowtools.enums.JobStatus;
import com.shadowtools.exception.BusinessException;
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
    private final FeedbackService feedbackService;

    @Override
    public DashboardResponse dashboard() {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime week = now.minusDays(7);
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (JobStatus s : JobStatus.values()) byStatus.put(s.name(), 0L);
        jobRepository.statusCounts(week).forEach(r -> byStatus.put(r[0].toString(), ((Number) r[1]).longValue()));
        List<Map<String, Object>> top = new ArrayList<>();
        jobRepository.topTools(week, PageRequest.of(0, 10)).forEach(r -> top.add(Map.of("tool", r[0], "jobs", ((Number) r[1]).longValue())));
        Map<String, Long> toolStatus = new LinkedHashMap<>();
        toolRepository.findAllActive().forEach(t -> toolStatus.merge(t.getStatus().name(), 1L, Long::sum));
        Map<String, Boolean> worker = workerClient.availableTools();

        Long avgMs = null;
        List<Object[]> dur = jobRepository.durationSummary(week);
        if (!dur.isEmpty() && dur.get(0)[0] != null) avgMs = Math.round(((Number) dur.get(0)[0]).doubleValue());
        long inBytes = 0, inFiles = 0;
        List<Object[]> in = jobRepository.inputSummary(week);
        if (!in.isEmpty()) {
            inBytes = num(in.get(0)[0]);
            inFiles = num(in.get(0)[1]);
        }
        FeedbackStatsResponse fb = feedbackService.stats();
        List<CountDay> feedbackDaily = fb.daily30d().stream().map(d -> new CountDay(d.date(), d.count())).toList();

        return new DashboardResponse(
                userRepository.countByIsDeletedFalse(),
                userRepository.countByIsDeletedFalseAndCreatedAtAfter(now.minusDays(30)),
                jobRepository.countByCreatedAtAfter(now.minusHours(24)),
                byStatus, top, toolStatus, worker, !worker.isEmpty(),
                jobsDaily(14),
                countDaily(userRepository.dailySignups(LocalDate.now().minusDays(29).atStartOfDay()), 30),
                feedbackDaily,
                avgMs, inBytes, inFiles,
                new FeedbackSummary(fb.total(), fb.unread(), fb.byStatus().getOrDefault("PENDING", 0L), fb.avgRating()));
    }

    /** Last {@code days} days (oldest first), zero-filled, jobs split into completed / failed / other. */
    private List<JobsDay> jobsDaily(int days) {
        LocalDate start = LocalDate.now().minusDays(days - 1L);
        Map<LocalDate, long[]> m = new HashMap<>();
        for (Object[] r : jobRepository.dailyStatusCounts(start.atStartOfDay())) {
            long[] a = m.computeIfAbsent(toDate(r[0]), k -> new long[3]);
            String status = r[1].toString();
            // EXPIRED = a completed job whose result file was cleaned up, so it counts as completed
            int idx = "COMPLETED".equals(status) || "EXPIRED".equals(status) ? 0 : "FAILED".equals(status) ? 1 : 2;
            a[idx] += num(r[2]);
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
        rows.forEach(r -> m.put(toDate(r[0]), num(r[1])));
        List<CountDay> out = new ArrayList<>(days);
        for (LocalDate d = start; !d.isAfter(LocalDate.now()); d = d.plusDays(1)) out.add(new CountDay(d.toString(), m.getOrDefault(d, 0L)));
        return out;
    }

    private static LocalDate toDate(Object v) {
        if (v instanceof java.sql.Date d) return d.toLocalDate();
        if (v instanceof LocalDate d) return d;
        if (v instanceof java.util.Date d) return new java.sql.Date(d.getTime()).toLocalDate();
        return LocalDate.parse(v.toString().substring(0, 10));
    }

    private static long num(Object v) {
        return v == null ? 0L : ((Number) v).longValue();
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
