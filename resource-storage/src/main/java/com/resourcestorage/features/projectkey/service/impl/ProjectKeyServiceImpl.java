package com.resourcestorage.features.projectkey.service.impl;

import com.resourcestorage.exception.ApiException;
import com.resourcestorage.features.projectkey.dto.filter.ProjectKeyFilterRequest;
import com.resourcestorage.features.projectkey.dto.request.ProjectKeyRequest;
import com.resourcestorage.features.projectkey.dto.request.ProjectKeyUpdateRequest;
import com.resourcestorage.features.projectkey.dto.response.ProjectKeyResponse;
import com.resourcestorage.features.projectkey.mapper.ProjectKeyMapper;
import com.resourcestorage.features.projectkey.repository.ProjectKeyRepository;
import com.resourcestorage.features.projectkey.service.ProjectKeyService;
import com.resourcestorage.shared.pagination.PaginationUtils;
import com.resourcestorage.features.projectkey.specification.ProjectKeySpecification;
import com.resourcestorage.shared.component.ProjectKeyGenerator;

import lombok.RequiredArgsConstructor;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ProjectKeyServiceImpl implements ProjectKeyService {

    private static final Map<String, String> SORT =
            Map.of("createdAt", "createdAt", "name", "name", "code", "code");

    private final ProjectKeyRepository projects;
    private final ProjectKeyMapper mapper;
    private final ProjectKeyGenerator keyGenerator;

    @Override
    @Transactional(readOnly = true)
    public List<ProjectKeyResponse> list(ProjectKeyFilterRequest filter) {
        var records =
                projects.findAll(
                        ProjectKeySpecification.filter(filter),
                        PaginationUtils.createSort(filter, SORT, "createdAt", "id"));

        return mapper.toResponses(records);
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
