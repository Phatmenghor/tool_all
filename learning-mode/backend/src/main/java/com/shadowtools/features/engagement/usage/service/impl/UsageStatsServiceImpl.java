package com.shadowtools.features.engagement.usage.service.impl;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.features.catalog.masterdata.specification.ToolSpecification;
import com.shadowtools.features.engagement.usage.dto.request.PopularToolsRequest;
import com.shadowtools.features.engagement.usage.dto.request.UsageStatsRequest;
import com.shadowtools.features.engagement.usage.dto.response.CategoryViews;
import com.shadowtools.features.engagement.usage.dto.response.DailyUsage;
import com.shadowtools.features.engagement.usage.dto.response.ToolRank;
import com.shadowtools.features.engagement.usage.dto.response.UsageStatsResponse;
import com.shadowtools.features.engagement.usage.mapper.ToolUsageMapper;
import com.shadowtools.features.engagement.usage.repository.ToolUsageLogRepository;
import com.shadowtools.features.engagement.usage.service.UsageStatsService;
import com.shadowtools.shared.utils.ReportingValues;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

/** Statistics built from the stored rows; nothing here is a fixed or sample number. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UsageStatsServiceImpl implements UsageStatsService {

    /** How long a public list is reused before it is read again. */
    private static final long PUBLIC_TTL_MILLIS = 60_000L;

    private static final int PUBLIC_CACHE_MAX = 200;

    /** Tools considered when comparing two windows for trending. */
    private static final int TREND_POOL = 500;

    private record Cached(List<ToolRank> value, long expiresAt) {}

    private final Map<String, Cached> publicCache = new ConcurrentHashMap<>();

    private final ToolUsageLogRepository repository;
    private final ToolUsageMapper mapper;

    @Override
    public UsageStatsResponse adminStats(UsageStatsRequest request) {
        int days = request.getDays() == null ? 30 : request.getDays();
        int limit = request.getLimit() == null ? 10 : request.getLimit();
        boolean withTest = Boolean.TRUE.equals(request.getIncludeTest());

        LocalDateTime today = LocalDate.now().atStartOfDay();
        LocalDateTime tomorrow = today.plusDays(1);
        LocalDateTime from = today.minusDays(days - 1L);

        // Totals over fixed calendar windows.
        long total = repository.countAll(withTest);
        long viewsToday = repository.countBetween(today, tomorrow, withTest);
        long views7d = repository.countBetween(today.minusDays(6), tomorrow, withTest);
        long views30d = repository.countBetween(today.minusDays(29), tomorrow, withTest);
        long inWindow = repository.countBetween(from, tomorrow, withTest);

        // Registered against guest activity in the chosen window.
        Object[] actors = repository.actorTotals(from, tomorrow, withTest).get(0);

        // The busiest tools, and the ones that grew.
        List<ToolRank> popular = ranks(repository.topTools(from, tomorrow, withTest, PageRequest.of(0, limit)));
        List<ToolRank> trending = trend(days, limit, withTest, false);

        List<CategoryViews> categories = new ArrayList<>();
        for (Object[] row : repository.categoryViews(from, tomorrow, withTest))
            categories.add(new CategoryViews((String) row[0], ReportingValues.countOrZero(row[1])));

        var recent =
                withTest
                        ? repository.findTop10ByIsDeletedFalseOrderByOccurredAtDesc()
                        : repository.findTop10ByIsDeletedFalseAndTestRecordFalseOrderByOccurredAtDesc();

        return new UsageStatsResponse(
                days,
                withTest,
                total,
                viewsToday,
                views7d,
                views30d,
                inWindow,
                ReportingValues.countOrZero(actors[0]),
                ReportingValues.countOrZero(actors[1]),
                ReportingValues.countOrZero(actors[2]),
                ReportingValues.countOrZero(actors[3]),
                repository.countTestRecords(),
                daily(days, from, withTest),
                popular,
                trending,
                categories,
                mapper.toResponses(recent));
    }

    @Override
    public List<ToolRank> popular(PopularToolsRequest request) {
        int days = request.getDays() == null ? 7 : request.getDays();
        int limit = request.getLimit() == null ? 10 : request.getLimit();
        return cached(
                "popular:" + days + ":" + limit,
                () -> {
                    LocalDateTime tomorrow = LocalDate.now().atStartOfDay().plusDays(1);
                    return ranks(
                            repository.topPublicTools(
                                    tomorrow.minusDays(days),
                                    tomorrow,
                                    ToolSpecification.USABLE,
                                    CategoryStatus.DISABLED,
                                    PageRequest.of(0, limit)));
                });
    }

    @Override
    public List<ToolRank> trending(PopularToolsRequest request) {
        int days = request.getDays() == null ? 7 : request.getDays();
        int limit = request.getLimit() == null ? 10 : request.getLimit();
        return cached("trending:" + days + ":" + limit, () -> trend(days, limit, false, true));
    }

    @Override
    public void evictPublicCache() {
        publicCache.clear();
    }

    // Current window against the window of the same length right before it.
    private List<ToolRank> trend(int days, int limit, boolean withTest, boolean publicOnly) {
        LocalDateTime tomorrow = LocalDate.now().atStartOfDay().plusDays(1);
        LocalDateTime from = tomorrow.minusDays(days);
        LocalDateTime previousFrom = from.minusDays(days);

        List<Object[]> current = rows(from, tomorrow, withTest, publicOnly);
        Map<String, Long> previous = new HashMap<>();
        for (Object[] row : rows(previousFrom, from, withTest, publicOnly))
            previous.put((String) row[0], ReportingValues.countOrZero(row[3]));

        List<ToolRank> grown = new ArrayList<>();
        for (Object[] row : current) {
            long views = ReportingValues.countOrZero(row[3]);
            long before = previous.getOrDefault(row[0], 0L);
            if (views <= before) continue;
            Double growth = before == 0 ? null : Math.round((views - before) * 1000.0 / before) / 10.0;
            grown.add(new ToolRank(0, (String) row[0], (String) row[1], (String) row[2], views, before, growth));
        }
        grown.sort(
                Comparator.comparingLong((ToolRank r) -> r.getViews() - r.getPreviousViews())
                        .reversed()
                        .thenComparing(Comparator.comparingLong(ToolRank::getViews).reversed())
                        .thenComparing(ToolRank::getSlug));

        List<ToolRank> top = new ArrayList<>();
        for (ToolRank r : grown.subList(0, Math.min(limit, grown.size())))
            top.add(new ToolRank(top.size() + 1, r.getSlug(), r.getName(), r.getCategorySlug(), r.getViews(), r.getPreviousViews(), r.getGrowthPercent()));
        return top;
    }

    private List<Object[]> rows(
            LocalDateTime from, LocalDateTime to, boolean withTest, boolean publicOnly) {
        PageRequest pool = PageRequest.of(0, TREND_POOL);
        return publicOnly
                ? repository.topPublicTools(from, to, ToolSpecification.USABLE, CategoryStatus.DISABLED, pool)
                : repository.topTools(from, to, withTest, pool);
    }

    private static List<ToolRank> ranks(List<Object[]> rows) {
        List<ToolRank> out = new ArrayList<>();
        for (Object[] row : rows)
            out.add(
                    new ToolRank(
                            out.size() + 1,
                            (String) row[0],
                            (String) row[1],
                            (String) row[2],
                            ReportingValues.countOrZero(row[3]),
                            0L,
                            null));
        return out;
    }

    // One entry per day of the window, zero where nothing happened.
    private List<DailyUsage> daily(int days, LocalDateTime from, boolean withTest) {
        Map<LocalDate, long[]> byDay = new HashMap<>();
        for (Object[] row : repository.dailyViews(from, withTest))
            byDay.put(
                    ReportingValues.toDate(row[0]),
                    new long[] {
                        ReportingValues.countOrZero(row[1]), ReportingValues.countOrZero(row[2])
                    });
        List<DailyUsage> out = new ArrayList<>(days);
        LocalDate start = from.toLocalDate();
        for (int i = 0; i < days; i++) {
            LocalDate day = start.plusDays(i);
            long[] v = byDay.getOrDefault(day, new long[] {0, 0});
            out.add(new DailyUsage(day, v[0], v[1], v[0] + v[1]));
        }
        return out;
    }

    private List<ToolRank> cached(String key, Supplier<List<ToolRank>> loader) {
        long now = System.currentTimeMillis();
        Cached hit = publicCache.get(key);
        if (hit != null && hit.expiresAt() > now) return hit.value();
        List<ToolRank> fresh = loader.get();
        if (publicCache.size() >= PUBLIC_CACHE_MAX) publicCache.clear();
        publicCache.put(key, new Cached(fresh, now + PUBLIC_TTL_MILLIS));
        return fresh;
    }
}
