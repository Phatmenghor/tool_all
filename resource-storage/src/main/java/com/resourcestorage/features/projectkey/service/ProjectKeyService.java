package com.resourcestorage.features.projectkey.service;

import com.resourcestorage.features.projectkey.dto.filter.ProjectKeyFilterRequest;
import com.resourcestorage.features.projectkey.dto.request.ProjectKeyRequest;
import com.resourcestorage.features.projectkey.dto.request.ProjectKeyUpdateRequest;
import com.resourcestorage.features.projectkey.dto.response.ProjectKeyResponse;
import com.resourcestorage.features.storage.dto.response.DeletedAssetsResponse;
import com.resourcestorage.shared.dto.PaginationResponse;

import java.util.UUID;

public interface ProjectKeyService {
    PaginationResponse<ProjectKeyResponse> getAll(ProjectKeyFilterRequest filter);

    ProjectKeyResponse getById(UUID id);

    ProjectKeyResponse create(ProjectKeyRequest request);

    ProjectKeyResponse update(UUID id, ProjectKeyUpdateRequest request);

    ProjectKeyResponse delete(UUID id);

    DeletedAssetsResponse deleteImages(UUID id);
}
