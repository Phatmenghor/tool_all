package com.shadowtools.features.jobs.repository;

import com.shadowtools.enums.JobStatus;
import com.shadowtools.features.jobs.models.ProcessingJob;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Queries jobs, expiration candidates and processing statistics. */
@Repository
public interface ProcessingJobRepository
        extends JpaRepository<ProcessingJob, UUID>, JpaSpecificationExecutor<ProcessingJob> {
    Optional<ProcessingJob> findByIdAndIsDeletedFalse(UUID id);

    List<ProcessingJob> findByStatusAndExpiresAtBefore(JobStatus status, LocalDateTime time);

    long countByStatus(JobStatus status);

    long countByCreatedAtAfter(LocalDateTime time);

    @Query(
            "select j.toolSlug, count(j) from ProcessingJob j where j.createdAt >= :since group by"
                    + " j.toolSlug order by count(j) desc")
    List<Object[]> topTools(
            @Param("since") LocalDateTime since, org.springframework.data.domain.Pageable pageable);

    @Query(
            "select j.status, count(j) from ProcessingJob j where j.createdAt >= :since group by"
                    + " j.status")
    List<Object[]> statusCounts(@Param("since") LocalDateTime since);

    /** Rows of [day, status, count] since the given time. */
    @Query(
            value =
                    "select cast(created_at as date) as d, status, count(*) from processing_jobs"
                        + " where created_at >= :since group by cast(created_at as date), status"
                        + " order by d",
            nativeQuery = true)
    List<Object[]> dailyStatusCounts(@Param("since") LocalDateTime since);

    @Query(
            "select avg(j.durationMs), count(j) from ProcessingJob j where j.createdAt >= :since"
                    + " and j.status in (com.shadowtools.enums.JobStatus.COMPLETED,"
                    + " com.shadowtools.enums.JobStatus.EXPIRED) and j.durationMs is not null")
    List<Object[]> durationSummary(@Param("since") LocalDateTime since);

    @Query(
            "select coalesce(sum(j.inputBytes), 0), coalesce(sum(j.inputFiles), 0) from"
                    + " ProcessingJob j where j.createdAt >= :since")
    List<Object[]> inputSummary(@Param("since") LocalDateTime since);
}
