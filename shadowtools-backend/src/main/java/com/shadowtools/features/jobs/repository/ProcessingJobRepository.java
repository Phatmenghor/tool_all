package com.shadowtools.features.jobs.repository;

import com.shadowtools.enums.job.JobStatus;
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

@Repository
public interface ProcessingJobRepository extends JpaRepository<ProcessingJob, UUID>, JpaSpecificationExecutor<ProcessingJob> {
    Optional<ProcessingJob> findByIdAndIsDeletedFalse(UUID id);

    List<ProcessingJob> findByStatusAndExpiresAtBefore(JobStatus status, LocalDateTime time);

    long countByStatus(JobStatus status);

    long countByCreatedAtAfter(LocalDateTime time);

    @Query("select j.toolSlug, count(j) from ProcessingJob j where j.createdAt >= :since group by j.toolSlug order by count(j) desc")
    List<Object[]> topTools(@Param("since") LocalDateTime since, org.springframework.data.domain.Pageable pageable);

    @Query("select j.status, count(j) from ProcessingJob j where j.createdAt >= :since group by j.status")
    List<Object[]> statusCounts(@Param("since") LocalDateTime since);
}
