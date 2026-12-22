package com.shadowtools.free.features.quotas.repository;

import com.shadowtools.free.features.auth.dto.response.ApiKeyStatisticsResponse.DailyCount;
import com.shadowtools.free.features.auth.dto.response.ApiKeyStatisticsResponse.EndpointCount;
import com.shadowtools.free.features.quotas.models.RequestStat;
import com.shadowtools.free.features.quotas.models.RequestStatId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

/** Stores and sums the per-key request counters. */
public interface RequestStatsRepository extends JpaRepository<RequestStat, RequestStatId> {

    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update RequestStat s set s.hits = s.hits + 1, s.millis = s.millis + :millis"
            + " where s.boxId = :box and s.statDay = :day and s.method = :method and s.endpoint = :endpoint and s.status = :status")
    int increment(@Param("box") long box, @Param("day") String day, @Param("method") String method,
            @Param("endpoint") String endpoint, @Param("status") int status, @Param("millis") long millis);

    @Query("select coalesce(sum(s.hits), 0), coalesce(sum(case when s.status < 400 then s.hits else 0 end), 0),"
            + " coalesce(sum(case when s.statDay = :today then s.hits else 0 end), 0), coalesce(sum(s.millis), 0)"
            + " from RequestStat s where s.boxId = :box")
    List<Object[]> totalRows(@Param("box") long box, @Param("today") String today);

    @Query("select s.method, sum(s.hits) from RequestStat s where s.boxId = :box group by s.method order by s.method")
    List<Object[]> methodRows(@Param("box") long box);

    @Query("select s.status, sum(s.hits) from RequestStat s where s.boxId = :box group by s.status order by s.status")
    List<Object[]> statusRows(@Param("box") long box);

    @Query("select s.statDay, sum(s.hits) from RequestStat s where s.boxId = :box group by s.statDay order by s.statDay desc")
    List<Object[]> dayRows(@Param("box") long box, Pageable page);

    @Query("select s.method, s.endpoint, sum(s.hits) from RequestStat s where s.boxId = :box"
            + " group by s.method, s.endpoint order by sum(s.hits) desc, s.endpoint")
    List<Object[]> endpointRows(@Param("box") long box, Pageable page);

    /** Counts one request; creates the day/route/status row when it is the first. */
    @Transactional
    default void record(long box, String day, String method, String endpoint, int status, long millis) {
        if (increment(box, day, method, endpoint, status, millis) == 0) {
            save(new RequestStat(box, day, method, endpoint, status, 1, millis));
        }
    }

    /** Totals of one key: all requests, successful ones, requests on {@code today}, and summed response time. */
    default Totals totals(long box, String today) {
        Object[] row = totalRows(box, today).getFirst();

        return new Totals(((Number) row[0]).longValue(), ((Number) row[1]).longValue(), ((Number) row[2]).longValue(), ((Number) row[3]).longValue());
    }

    default Map<String, Long> byMethod(long box) {
        Map<String, Long> result = new LinkedHashMap<>();
        methodRows(box).forEach(row -> result.put(String.valueOf(row[0]), ((Number) row[1]).longValue()));

        return result;
    }

    default Map<String, Long> byStatus(long box) {
        Map<String, Long> result = new LinkedHashMap<>();
        statusRows(box).forEach(row -> result.put(String.valueOf(row[0]), ((Number) row[1]).longValue()));

        return result;
    }

    /** The latest {@code days} days that have requests, newest first. */
    default List<DailyCount> latestDays(long box, int days) {
        return dayRows(box, PageRequest.of(0, days)).stream().map(row -> new DailyCount(String.valueOf(row[0]), ((Number) row[1]).longValue())).toList();
    }

    default List<EndpointCount> topEndpoints(long box, int limit) {
        return endpointRows(box, PageRequest.of(0, limit)).stream()
                .map(row -> new EndpointCount(row[0] + " " + row[1], ((Number) row[2]).longValue()))
                .toList();
    }

    /** Summed counters of one key. */
    @Value
    class Totals {
        long requests;
        long successful;
        long today;
        long millis;
    }
}
