package com.shadowtools.features.platform.settings.service;

import com.shadowtools.shared.dto.SearchFilterRequest;
import com.shadowtools.features.platform.settings.dto.request.SettingCreateRequest;
import com.shadowtools.features.platform.settings.dto.response.SettingResponse;
import com.shadowtools.features.platform.settings.dto.request.SettingUpdateRequest;
import com.shadowtools.shared.dto.PaginationResponse;
import java.util.Map;

/**
 * Site settings: admin CRUD plus the cached public subset. Every write evicts the public cache
 * (annotated on the write methods themselves, so eviction always goes through the Spring proxy).
 */
public interface SettingService {

    /** Returns settings exposed to unauthenticated clients. */
    Map<String, String> getPublicSettings();

    PaginationResponse<SettingResponse> search(SearchFilterRequest f);

    SettingResponse create(SettingCreateRequest body);

    SettingResponse update(String key, SettingUpdateRequest body);

    void delete(String key);
}
