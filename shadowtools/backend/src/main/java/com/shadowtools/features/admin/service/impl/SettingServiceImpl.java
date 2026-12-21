package com.shadowtools.features.admin.service.impl;

import com.shadowtools.shared.constants.CacheNames;
import com.shadowtools.features.admin.specification.SettingSpecification;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.dto.SettingDtos.SettingCreateRequest;
import com.shadowtools.features.admin.dto.SettingDtos.SettingFilterRequest;
import com.shadowtools.features.admin.dto.SettingDtos.SettingResponse;
import com.shadowtools.features.admin.dto.SettingDtos.SettingUpdateRequest;
import com.shadowtools.features.admin.mapper.SettingMapper;
import com.shadowtools.features.admin.models.SiteSetting;
import com.shadowtools.features.admin.repository.SiteSettingRepository;
import com.shadowtools.features.admin.service.SettingService;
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

    private static final Set<String> SORTABLE = Set.of("createdAt", "updatedAt");

    /** Only these settings are exposed to anonymous visitors. */
    private static final Set<String> PUBLIC_KEYS =
            Set.of("ads.enabled", "ads.slot.header", "ads.slot.sidebar", "site.announcement");

    private static final String PUBLIC_CACHE = CacheNames.PUBLIC_SETTINGS;

    private final SiteSettingRepository settingRepository;
    private final PaginationMapper paginationMapper;
    private final SettingMapper settingMapper;

    @Override
    @Transactional(readOnly = true)
    @Cacheable(cacheNames = PUBLIC_CACHE, sync = true)
    public Map<String, String> getPublicSettings() {
        return settingRepository.findAll().stream()
                .filter(s -> PUBLIC_KEYS.contains(s.getKey()))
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
                        SettingSpecification.filter(f),
                        PaginationUtils.createPageable(f, SORTABLE, "key", "ASC"));
        return paginationMapper.toPaginationResponse(
                page, list -> list.stream().map(settingMapper::toResponse).toList());
    }

    @Override
    @CacheEvict(cacheNames = PUBLIC_CACHE, allEntries = true)
    public SettingResponse create(SettingCreateRequest body) {
        if (settingRepository.findByKey(body.getKey()).isPresent())
            throw BusinessException.conflict("A setting with this key already exists", "KEY_TAKEN");
        SiteSetting s = new SiteSetting();
        s.setKey(body.getKey());
        s.setValue(body.getValue());
        s.setDescription(body.getDescription());
        return settingMapper.toResponse(settingRepository.save(s));
    }

    @Override
    @CacheEvict(cacheNames = PUBLIC_CACHE, allEntries = true)
    public SettingResponse update(String key, SettingUpdateRequest body) {
        SiteSetting s = find(key);
        s.setValue(body.getValue());
        if (body.getDescription() != null) s.setDescription(body.getDescription());
        return settingMapper.toResponse(settingRepository.save(s));
    }

    @Override
    @CacheEvict(cacheNames = PUBLIC_CACHE, allEntries = true)
    public void delete(String key) {
        settingRepository.delete(find(key));
    }

    private SiteSetting find(String key) {
        return settingRepository
                .findByKey(key)
                .orElseThrow(() -> BusinessException.notFound("Setting not found"));
    }
}
