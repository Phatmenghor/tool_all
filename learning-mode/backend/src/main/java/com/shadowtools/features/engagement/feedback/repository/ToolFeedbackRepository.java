package com.shadowtools.features.engagement.feedback.repository;

import com.shadowtools.features.engagement.feedback.models.ToolFeedback;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Queries feedback records and moderation aggregates. */
public interface ToolFeedbackRepository
        extends JpaRepository<ToolFeedback, UUID>, JpaSpecificationExecutor<ToolFeedback> {

    Optional<ToolFeedback> findByIdAndIsDeletedFalse(UUID id);

    long countByIsDeletedFalse();

    long countByIsDeletedFalseAndIsReadFalse();

    @Query(
            "select f.status, count(f) from ToolFeedback f where f.isDeleted = false group by"
                    + " f.status")
    List<Object[]> statusCounts();

    @Query(
            "select avg(f.rating), count(f.rating) from ToolFeedback f where f.isDeleted = false"
                    + " and f.rating is not null")
    List<Object[]> ratingSummary();

    @Query(
            "select f.rating, count(f) from ToolFeedback f where f.isDeleted = false and f.rating"
                    + " is not null group by f.rating")
    List<Object[]> ratingCounts();

    @Query(
            "select f.toolSlug, max(f.toolName), count(f), avg(f.rating) from ToolFeedback f where"
                    + " f.isDeleted = false group by f.toolSlug order by count(f) desc")
    List<Object[]> topTools(Pageable pageable);

    /** Rows of [day, count] since the given time. */
    @Query(
            value =
                    "select cast(created_at as date) as d, count(*) from tool_feedback where"
                        + " is_deleted = false and created_at >= :since group by cast(created_at as"
                        + " date) order by d",
            nativeQuery = true)
    List<Object[]> dailyCounts(@Param("since") LocalDateTime since);

    List<ToolFeedback> findTop5ByIsDeletedFalseOrderByCreatedAtDesc();
}
