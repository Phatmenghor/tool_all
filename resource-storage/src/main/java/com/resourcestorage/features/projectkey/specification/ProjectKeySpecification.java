package com.resourcestorage.features.projectkey.specification;

import com.resourcestorage.features.projectkey.dto.filter.ProjectKeyFilterRequest;
import com.resourcestorage.features.projectkey.models.ProjectKeyEntity;
import com.resourcestorage.shared.specification.BaseSpecification;

import org.springframework.data.jpa.domain.Specification;

import java.util.Locale;

/** Search and status filter for the project list. Retired (deleted) projects are never listed. */
public final class ProjectKeySpecification extends BaseSpecification {

    private ProjectKeySpecification() {}

    public static Specification<ProjectKeyEntity> filter(ProjectKeyFilterRequest filter) {
        Specification<ProjectKeyEntity> notDeleted =
                (root, query, cb) -> cb.isFalse(root.get("isDeleted"));

        return notDeleted
                .and(containsText(filter.getSearch(), "code", "name"))
                .and(equalIfPresent("status", upperOrNull(filter.getStatus())));
    }

    private static String upperOrNull(String status) {
        return status == null || status.isBlank() ? null : status.strip().toUpperCase(Locale.ROOT);
    }
}
