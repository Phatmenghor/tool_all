package com.resourcestorage.features.projectkey.service.impl;

import com.resourcestorage.exception.ApiException;
import com.resourcestorage.features.projectkey.dto.filter.ProjectKeyFilterRequest;
import com.resourcestorage.features.projectkey.dto.request.ProjectKeyRequest;
import com.resourcestorage.features.projectkey.dto.request.ProjectKeyUpdateRequest;
import com.resourcestorage.features.projectkey.dto.response.ProjectKeyResponse;
import com.resourcestorage.features.projectkey.mapper.ProjectKeyMapper;
import com.resourcestorage.features.projectkey.repository.ProjectKeyRepository;
import com.resourcestorage.features.projectkey.service.ProjectKeyService;
import com.resourcestorage.features.projectkey.specification.ProjectKeySpecification;
import com.resourcestorage.shared.dto.PaginationResponse;
import com.resourcestorage.shared.mapper.PaginationMapper;
import com.resourcestorage.shared.pagination.PaginationUtils;
import com.resourcestorage.shared.component.ProjectKeyGenerator;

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

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<ProjectKeyResponse> getAll(ProjectKeyFilterRequest filter) {
        // Newest first; the repository query owns the ordering
        var page =
                projects.findAll(
                        ProjectKeySpecification.filter(filter),
                        PaginationUtils.createPageable(filter));

        return pagination.toPaginationResponse(page.map(mapper::toResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public ProjectKeyResponse getById(UUID id) {
        var record =
                projects.findById(id)
                        .filter(project -> !project.getIsDeleted())
                        .orElseThrow(() -> ApiException.notFound("Media project not found"));

        return mapper.toResponse(record);
    }

    @Override
    @Transactional
    public ProjectKeyResponse create(ProjectKeyRequest request) {
        String code = keyGenerator.generateCode(request.getName());
        var record = mapper.toEntity(request, code, keyGenerator.generate());

        try {
            projects.saveAndFlush(record);
        } catch (DataIntegrityViolationException error) {
            throw ApiException.conflict("Project code is already in use");
        }

        return mapper.toResponse(record);
    }

    @Override
    @Transactional
    public ProjectKeyResponse update(UUID id, ProjectKeyUpdateRequest request) {
        var record =
                projects.findForUpdate(id)
                        .filter(project -> !project.getIsDeleted())
                        .orElseThrow(() -> ApiException.notFound("Media project not found"));

        if (Boolean.TRUE.equals(request.getRegenerateKey())) {
            record.setProjectKey(keyGenerator.generate());
        }

        mapper.updateEntity(request, record);

        return mapper.toResponse(record);
    }

    @Override
    @Transactional
    public ProjectKeyResponse delete(UUID id) {
        var record =
                projects.findById(id)
                        .filter(project -> !project.getIsDeleted())
                        .orElseThrow(() -> ApiException.notFound("Media project not found"));

        record.setIsDeleted(true);

        return mapper.toResponse(record);
    }
}
