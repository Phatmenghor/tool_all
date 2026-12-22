package com.shadowtools.features.settings.service.impl;

import com.shadowtools.shared.constants.CacheNames;
import com.shadowtools.features.settings.specification.SettingSpecification;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.settings.dto.request.SettingCreateRequest;
import com.shadowtools.features.settings.dto.filter.SettingFilterRequest;
import com.shadowtools.features.settings.dto.response.SettingResponse;
import com.shadowtools.features.settings.dto.request.SettingUpdateRequest;
import com.shadowtools.features.settings.mapper.SettingMapper;
import com.shadowtools.features.settings.models.SiteSetting;
import com.shadowtools.features.settings.repository.SiteSettingRepository;
import com.shadowtools.features.settings.service.SettingService;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Manages site settings and their public cache. */
@Service
@RequiredArgsConstructor
@Transactional
public class SettingServiceImpl implements SettingService {

    /** Only these settings are exposed to anonymous visitors. */
    private static final Set<String> PUBLIC_KEYS =
            Set.of("ads.enabled", "ads.slot.header", "ads.slot.sidebar", "site.announcement");

    private final SiteSettingRepository settingRepository;
    private final PaginationMapper paginationMapper;
    private final SettingMapper settingMapper;

    @Override
    @Transactional(readOnly = true)
    @Cacheable(cacheNames = CacheNames.PUBLIC_SETTINGS, sync = true)
    public Map<String, String> getPublicSettings() {
        return settingRepository.findByKeyIn(PUBLIC_KEYS).stream()
                .collect(
                        Collectors.toMap(
                                SiteSetting::getKey,
                                s -> s.getValue() == null ? "" : s.getValue()));
    }

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<SettingResponse> search(SettingFilterRequest f) {
        var page =
                settingRepository.findAll(
                        SettingSpecification.filter(f), PaginationUtils.createPageable(f));
        return paginationMapper.toPaginationResponse(
                page, list -> list.stream().map(settingMapper::toResponse).toList());
    }

    @Override
    @Transactional(readOnly = true)
    public SettingResponse getByKey(String key) {
        return settingMapper.toResponse(find(key));
    }

    @Override
    @CacheEvict(cacheNames = CacheNames.PUBLIC_SETTINGS, allEntries = true)
    public SettingResponse create(SettingCreateRequest body) {
        if (settingRepository.findByKey(body.getKey()).isPresent())
            throw BusinessException.conflict("A setting with this key already exists", "KEY_TAKEN");
        SiteSetting s = settingMapper.toEntity(body);
        return settingMapper.toResponse(settingRepository.save(s));
    }

    @Override
    @CacheEvict(cacheNames = CacheNames.PUBLIC_SETTINGS, allEntries = true)
    public SettingResponse update(String key, SettingUpdateRequest body) {
        SiteSetting s = find(key);
        settingMapper.updateEntity(body, s);
        return settingMapper.toResponse(settingRepository.save(s));
    }

    @Override
    @CacheEvict(cacheNames = CacheNames.PUBLIC_SETTINGS, allEntries = true)
    public void delete(String key) {
        settingRepository.delete(find(key));
    }

    private SiteSetting find(String key) {
        return settingRepository
                .findByKey(key)
                .orElseThrow(() -> BusinessException.notFound("Setting not found"));
    }
}
