package com.resourcestorage.features.projectkey.service.impl;

import com.resourcestorage.exception.ApiException;
import com.resourcestorage.features.projectkey.component.ProjectKeyGenerator;
import com.resourcestorage.features.projectkey.dto.filter.ProjectKeyFilterRequest;
import com.resourcestorage.features.projectkey.dto.request.ProjectKeyRequest;
import com.resourcestorage.features.projectkey.dto.request.ProjectKeyUpdateRequest;
import com.resourcestorage.features.projectkey.dto.response.ProjectKeyResponse;
import com.resourcestorage.features.projectkey.mapper.ProjectKeyMapper;
import com.resourcestorage.features.projectkey.models.ProjectKeyEntity;
import com.resourcestorage.features.projectkey.repository.ProjectKeyRepository;
import com.resourcestorage.features.projectkey.service.ProjectKeyService;
import com.resourcestorage.features.projectkey.specification.ProjectKeySpecification;
import com.resourcestorage.features.storage.dto.response.DeletedAssetsResponse;
import com.resourcestorage.features.storage.service.StorageService;
import com.resourcestorage.shared.constant.ErrorMessages;
import com.resourcestorage.shared.dto.PaginationResponse;
import com.resourcestorage.shared.mapper.PaginationMapper;
import com.resourcestorage.shared.pagination.PaginationUtils;

import lombok.RequiredArgsConstructor;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ProjectKeyServiceImpl implements ProjectKeyService {


    private final ProjectKeyRepository projects;
    private final ProjectKeyMapper mapper;
    private final ProjectKeyGenerator keyGenerator;
    private final PaginationMapper pagination;
    private final StorageService storage;

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<ProjectKeyResponse> getAll(ProjectKeyFilterRequest filter) {
        // Newest first (default sort in PaginationUtils)
        var page =
                projects.findAll(
                        ProjectKeySpecification.filter(filter),
                        PaginationUtils.createPageable(filter));

        return pagination.toPaginationResponse(page.map(mapper::toResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public ProjectKeyResponse getById(UUID id) {
        return mapper.toResponse(findActive(id));
    }

    @Override
    @Transactional
    public ProjectKeyResponse create(ProjectKeyRequest request) {
        // Code comes from the name; the secret key is generated and shown to the caller
        String code = keyGenerator.generateCode(request.getName());
        var project = mapper.toEntity(request, code, keyGenerator.generate());

        try {
            projects.saveAndFlush(project);
        } catch (DataIntegrityViolationException error) {
            throw ApiException.conflict("Project code is already in use");
        }

        return mapper.toResponse(project);
    }

    @Override
    @Transactional
    public ProjectKeyResponse update(UUID id, ProjectKeyUpdateRequest request) {
        // Row lock so two updates cannot rotate the key at the same time
        var project =
                projects.findForUpdate(id)
                        .filter(found -> !found.getIsDeleted())
                        .orElseThrow(() -> ApiException.notFound(ErrorMessages.PROJECT_NOT_FOUND));

        // Rotating the key invalidates the old one at once
        if (Boolean.TRUE.equals(request.getRegenerateKey())) {
            project.setProjectKey(keyGenerator.generate());
        }

        mapper.updateEntity(request, project);

        return mapper.toResponse(project);
    }

    @Override
    @Transactional
    public ProjectKeyResponse delete(UUID id) {
        // Soft delete: the code stays reserved
        var project = findActive(id);
        project.setIsDeleted(true);

        return mapper.toResponse(project);
    }

    @Override
    @Transactional
    public DeletedAssetsResponse deleteImages(UUID id) {
        // Clears every image of this project; the project itself stays
        var project = findActive(id);

        return storage.deleteAll(project.getCode());
    }

    private ProjectKeyEntity findActive(UUID id) {
        return projects.findById(id)
                .filter(found -> !found.getIsDeleted())
                .orElseThrow(() -> ApiException.notFound(ErrorMessages.PROJECT_NOT_FOUND));
    }
}
