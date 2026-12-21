package com.shadowtools.features.admin.service;

import com.shadowtools.features.admin.dto.SettingDtos.SettingCreateRequest;
import com.shadowtools.features.admin.dto.SettingDtos.SettingFilterRequest;
import com.shadowtools.features.admin.dto.SettingDtos.SettingResponse;
import com.shadowtools.features.admin.dto.SettingDtos.SettingUpdateRequest;
import com.shadowtools.shared.dto.PaginationResponse;
import java.util.Map;

/**
 * Site settings: admin CRUD plus the cached public subset. Every write evicts the public cache
 * (annotated on the write methods themselves, so eviction always goes through the Spring proxy).
 */
public interface SettingService {

    /** Returns settings exposed to unauthenticated clients. */
    Map<String, String> getPublicSettings();

    PaginationResponse<SettingResponse> search(SettingFilterRequest f);

    SettingResponse create(SettingCreateRequest body);

    SettingResponse update(String key, SettingUpdateRequest body);

    void delete(String key);
}
