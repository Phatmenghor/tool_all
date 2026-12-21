package com.shadowtools.features.jobs.specification;

import com.shadowtools.features.jobs.dto.JobDtos.JobFilterRequest;
import com.shadowtools.features.jobs.models.ProcessingJob;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

import java.util.UUID;

/** Processing history: one user's jobs, not deleted, optional status and tool. */
public final class JobSpecification extends BaseSpecification {
    private JobSpecification() {}

    /** Restricts processing history to the supplied account. */
    public static Specification<ProcessingJob> ownedBy(UUID userId) {
        return equalIfPresent("userId", userId);
    }

    public static Specification<ProcessingJob> filter(
            JobFilterRequest f, Specification<ProcessingJob> base) {
        return Specification.<ProcessingJob>where(active())
                .and(base)
                .and(equalIfPresent("status", f.getStatus()))
                .and(equalIfPresent("toolSlug", f.getToolSlug()));
    }
}
