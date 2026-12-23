package com.shadowtools.features.usage.repository;

import com.shadowtools.features.usage.models.ToolUsageLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Queries usage rows and the aggregates behind the dashboard and the popular-tools lists. */
public interface ToolUsageLogRepository
        extends JpaRepository<ToolUsageLog, UUID>, JpaSpecificationExecutor<ToolUsageLog> {

    @EntityGraph(attributePaths = {"tool", "tool.category", "user"})
    Optional<ToolUsageLog> findByIdAndIsDeletedFalse(UUID id);

    /** Pages of records with the tool, its category and the user loaded in the same query. */
    @Override
    @EntityGraph(attributePaths = {"tool", "tool.category", "user"})
    Page<ToolUsageLog> findAll(Specification<ToolUsageLog> spec, Pageable pageable);

    boolean existsByOpenId(String openId);

    /** Rows in [from, to) (statistics): not deleted, and test rows only when asked for. */
    @Query(
            "select count(l) from ToolUsageLog l where l.isDeleted = false and (:withTest = true or"
                    + " l.testRecord = false) and l.occurredAt >= :from and l.occurredAt < :to")
    long countBetween(
            @Param("from") LocalDateTime from,
            @Param("to") LocalDateTime to,
            @Param("withTest") boolean withTest);

    @Query(
            "select count(l) from ToolUsageLog l where l.isDeleted = false and (:withTest = true or"
                    + " l.testRecord = false)")
    long countAll(@Param("withTest") boolean withTest);

    @Query(
            "select count(l) from ToolUsageLog l where l.isDeleted = false and l.testRecord = true")
    long countTestRecords();

    /** [registered count, guest count, distinct signed-in users, distinct guests] in [from, to). */
    @Query(
            "select coalesce(sum(case when l.user is not null then 1 else 0 end), 0),"
                    + " coalesce(sum(case when l.user is null then 1 else 0 end), 0),"
                    + " count(distinct l.user.id), count(distinct l.guestKey) from ToolUsageLog l"
                    + " where l.isDeleted = false and (:withTest = true or l.testRecord = false)"
                    + " and l.occurredAt >= :from and l.occurredAt < :to")
    List<Object[]> actorTotals(
            @Param("from") LocalDateTime from,
            @Param("to") LocalDateTime to,
            @Param("withTest") boolean withTest);

    /** Rows of [slug, name, category slug, views] for the busiest tools in [from, to). */
    @Query(
            "select t.slug, t.name, c.slug, count(l) from ToolUsageLog l join l.tool t join"
                    + " t.category c where l.isDeleted = false and (:withTest = true or l.testRecord"
                    + " = false) and l.occurredAt >= :from and l.occurredAt < :to group by t.slug,"
                    + " t.name, c.slug order by count(l) desc, t.slug asc")
    List<Object[]> topTools(
            @Param("from") LocalDateTime from,
            @Param("to") LocalDateTime to,
            @Param("withTest") boolean withTest,
            Pageable pageable);

    /** Same as {@link #topTools} but only tools people can actually open (public lists). */
    @Query(
            "select t.slug, t.name, c.slug, count(l) from ToolUsageLog l join l.tool t join"
                    + " t.category c where l.isDeleted = false and l.testRecord = false and"
                    + " l.occurredAt >= :from and l.occurredAt < :to and t.isDeleted = false and"
                    + " t.active = true and t.enabled = true and t.published = true and t.archived"
                    + " = false and t.status in :usable and c.status <> :disabled group by t.slug,"
                    + " t.name, c.slug order by count(l) desc, t.slug asc")
    List<Object[]> topPublicTools(
            @Param("from") LocalDateTime from,
            @Param("to") LocalDateTime to,
            @Param("usable") List<com.shadowtools.enums.ToolStatus> usable,
            @Param("disabled") com.shadowtools.enums.CategoryStatus disabled,
            Pageable pageable);

    /** Rows of [category slug, views] in [from, to). */
    @Query(
            "select c.slug, count(l) from ToolUsageLog l join l.tool t join t.category c where"
                    + " l.isDeleted = false and (:withTest = true or l.testRecord = false) and"
                    + " l.occurredAt >= :from and l.occurredAt < :to group by c.slug order by"
                    + " count(l) desc")
    List<Object[]> categoryViews(
            @Param("from") LocalDateTime from,
            @Param("to") LocalDateTime to,
            @Param("withTest") boolean withTest);

    /** Rows of [day, registered views, guest views] since the given time. */
    @Query(
            value =
                    "select cast(occurred_at as date) as d, sum(case when user_id is not null then"
                        + " 1 else 0 end), sum(case when user_id is null then 1 else 0 end) from"
                        + " tool_usage_logs where is_deleted = false and (:withTest = true or"
                        + " is_test = false) and occurred_at >= :since group by cast(occurred_at"
                        + " as date) order by d",
            nativeQuery = true)
    List<Object[]> dailyViews(
            @Param("since") LocalDateTime since, @Param("withTest") boolean withTest);

    @EntityGraph(attributePaths = {"tool", "tool.category", "user"})
    List<ToolUsageLog> findTop10ByIsDeletedFalseOrderByOccurredAtDesc();

    @EntityGraph(attributePaths = {"tool", "tool.category", "user"})
    List<ToolUsageLog> findTop10ByIsDeletedFalseAndTestRecordFalseOrderByOccurredAtDesc();

    /** Brings one tool's use counter back in line with its real, non-test rows. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(
            value =
                    "update tool_definitions set use_count = (select count(*) from tool_usage_logs"
                        + " l where l.tool_id = :toolId and l.is_deleted = false and l.is_test ="
                        + " false) where id = :toolId",
            nativeQuery = true)
    int resyncUseCount(@Param("toolId") UUID toolId);

    /** Brings every tool's use counter back in line with the real, non-test rows. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(
            value =
                    "update tool_definitions set use_count = (select count(*) from tool_usage_logs"
                        + " l where l.tool_id = tool_definitions.id and l.is_deleted = false and"
                        + " l.is_test = false)",
            nativeQuery = true)
    int resyncUseCounts();
}
