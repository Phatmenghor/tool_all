package com.resourcestorage.features.projectkey.service;

import com.resourcestorage.features.projectkey.dto.filter.ProjectKeyFilterRequest;
import com.resourcestorage.features.projectkey.dto.request.ProjectKeyRequest;
import com.resourcestorage.features.projectkey.dto.request.ProjectKeyUpdateRequest;
import com.resourcestorage.features.projectkey.dto.response.ProjectKeyResponse;

import java.util.List;
import java.util.UUID;

public interface ProjectKeyService {
    List<ProjectKeyResponse> list(ProjectKeyFilterRequest filter);

    ProjectKeyResponse getById(UUID id);

    ProjectKeyResponse create(ProjectKeyRequest request);

    ProjectKeyResponse update(UUID id, ProjectKeyUpdateRequest request);

    ProjectKeyResponse delete(UUID id);
}
