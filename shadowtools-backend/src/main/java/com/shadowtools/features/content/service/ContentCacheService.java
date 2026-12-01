package com.shadowtools.features.content.service;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.content.controller.ContentController.BlogDetail;
import com.shadowtools.features.content.controller.ContentController.FaqDto;
import com.shadowtools.features.content.models.BlogPost;
import com.shadowtools.features.content.models.SiteSetting;
import com.shadowtools.features.content.repository.BlogPostRepository;
import com.shadowtools.features.content.repository.FaqRepository;
import com.shadowtools.features.content.repository.SiteSettingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** Redis-cached read service for public site settings, FAQs, and published blog posts. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ContentCacheService {

    private static final Set<String> PUBLIC_KEYS = Set.of("ads.enabled", "ads.slot.header", "ads.slot.sidebar", "site.announcement");

    private final SiteSettingRepository settingRepository;
    private final BlogPostRepository blogRepository;
    private final FaqRepository faqRepository;

    @Cacheable(cacheNames = "faqs", key = "#pageKey", sync = true)
    public List<FaqDto> getFaqs(String pageKey) {
        return faqRepository.findByPageKeyAndActiveTrueAndIsDeletedFalseOrderBySortOrderAsc(pageKey).stream()
                .map(f -> new FaqDto(f.getId(), f.getPageKey(), f.getQuestion(), f.getAnswer(), f.getSortOrder()))
                .toList();
    }

    @Cacheable(cacheNames = "publicSettings", sync = true)
    public Map<String, String> getPublicSettings() {
        return settingRepository.findAll().stream()
                .filter(s -> PUBLIC_KEYS.contains(s.getKey()))
                .collect(Collectors.toMap(SiteSetting::getKey, s -> s.getValue() == null ? "" : s.getValue()));
    }

    @Cacheable(cacheNames = "blogDetail", key = "#slug", sync = true)
    public BlogDetail getPublishedPost(String slug) {
        BlogPost p = blogRepository.findBySlugAndIsDeletedFalseAndStatus(slug, "PUBLISHED")
                .orElseThrow(() -> BusinessException.notFound("Post not found"));
        return new BlogDetail(p.getId(), p.getSlug(), p.getTitle(), p.getSummary(), p.getBody(),
                p.getStatus(), p.getPublishedAt(), p.getSeoTitle(), p.getSeoDescription(), p.getRelatedToolSlugs());
    }

    @CacheEvict(cacheNames = "publicSettings", allEntries = true)
    public void evictPublicSettings() {}

    @CacheEvict(cacheNames = "blogDetail", key = "#slug")
    public void evictBlogPost(String slug) {}
}
