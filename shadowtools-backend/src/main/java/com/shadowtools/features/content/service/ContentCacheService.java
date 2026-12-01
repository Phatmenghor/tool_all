package com.shadowtools.features.content.service;

import com.shadowtools.features.content.models.SiteSetting;
import com.shadowtools.features.content.repository.SiteSettingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** Redis-cached read service for public site public site settings. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ContentCacheService {

    private static final Set<String> PUBLIC_KEYS = Set.of("ads.enabled", "ads.slot.header", "ads.slot.sidebar", "site.announcement");

    private final SiteSettingRepository settingRepository;

    @Cacheable(cacheNames = "publicSettings", sync = true)
    public Map<String, String> getPublicSettings() {
        return settingRepository.findAll().stream()
                .filter(s -> PUBLIC_KEYS.contains(s.getKey()))
                .collect(Collectors.toMap(SiteSetting::getKey, s -> s.getValue() == null ? "" : s.getValue()));
    }

    @CacheEvict(cacheNames = "publicSettings", allEntries = true)
    public void evictPublicSettings() {}
}
