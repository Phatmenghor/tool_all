package com.resourcestorage.features.projectkey.component;

import com.resourcestorage.exception.ApiException;
import com.resourcestorage.features.projectkey.repository.ProjectKeyRepository;
import com.resourcestorage.shared.constant.ErrorMessages;
import com.resourcestorage.shared.constant.ProjectStatus;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class ProjectKeyGuard {

    private static final String ACCESS_DENIED = "Invalid project key or project access denied";

    private final ProjectKeyRepository projects;
    private final ProjectKeyGenerator keyGenerator;

    public String authorize(String supplied) {
        // Same answer for a malformed, unknown or disabled key, so keys cannot be probed
        if (!keyGenerator.isValidLength(supplied)) {
            throw ApiException.forbidden(ACCESS_DENIED);
        }

        return projects.resolveActiveKey(supplied)
                .orElseThrow(() -> ApiException.forbidden(ACCESS_DENIED));
    }

    /** Locks the project row so it cannot be disabled during an upload or deletion. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void lockActive(String code) {
        projects.findByCodeAndIsDeletedFalseAndStatus(code, ProjectStatus.ACTIVE)
                .orElseThrow(() -> ApiException.notFound(ErrorMessages.PROJECT_NOT_FOUND));
    }
}
