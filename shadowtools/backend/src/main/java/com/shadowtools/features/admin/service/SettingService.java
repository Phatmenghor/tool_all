package com.shadowtools.features.admin.service;

import com.shadowtools.features.admin.mapper.SettingMapper;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.dto.SettingDtos.SettingCreateRequest;
import com.shadowtools.features.admin.dto.SettingDtos.SettingFilterRequest;
import com.shadowtools.features.admin.dto.SettingDtos.SettingResponse;
import com.shadowtools.features.admin.dto.SettingDtos.SettingUpdateRequest;
import com.shadowtools.features.admin.models.SiteSetting;
import com.shadowtools.features.admin.repository.SiteSettingRepository;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** Site settings: admin CRUD plus the cached public subset. Every write evicts the public cache (annotated on the
 *  write methods themselves, so eviction always goes through the Spring proxy). */
public interface SettingService {

    Map<String, String> getPublicSettings();

    PaginationResponse<SettingResponse> search(SettingFilterRequest f);

    SettingResponse create(SettingCreateRequest body);

    SettingResponse update(String key, SettingUpdateRequest body);

    void delete(String key);
}
