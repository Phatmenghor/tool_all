package com.shadowtools.features.catalog.service;

import com.shadowtools.features.catalog.mapper.ToolContentMapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.AppProperties;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.service.AuditLogService;
import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.features.catalog.models.CategoryTranslation;
import com.shadowtools.features.catalog.models.ToolCategory;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.models.ToolTranslation;
import com.shadowtools.features.catalog.repository.CategoryTranslationRepository;
import com.shadowtools.features.catalog.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.repository.ToolTranslationRepository;
import com.shadowtools.features.jobs.service.WorkerClient;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import com.shadowtools.features.catalog.specification.CategorySpecification;
import com.shadowtools.features.catalog.specification.ToolSpecification;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.UUID;
import java.util.*;
import java.util.stream.Collectors;

public interface CatalogService {

    List<CategorySummary> getCategories();

    List<CategorySummary> getCategories(String locale);

    List<CategorySummary> getAllCategoriesForAdmin();

    PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin);

    PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin, String locale);

    ToolDetail getTool(String slug);

    ToolDetail getTool(String slug, String locale);

    ToolDetail getToolForAdmin(String slug, String locale);

    List<ToolSummary> getPopular(int limit);

    List<ToolSummary> getPopular(int limit, String locale);

    List<ToolSummary> getRecent(int limit);

    List<ToolSummary> getRecent(int limit, String locale);

    List<SitemapEntryResponse> getSitemapEntries();

    PaginationResponse<CategorySummary> searchCategories(CategoryFilterRequest f);

    Map<String, ToolTranslationDto> getToolTranslations(UUID toolId);

    List<CategorySummary> getCategories(String locale, String search);

    ToolSummary updateTool(UUID id, ToolUpdateRequest u);

    CategorySummary updateCategory(UUID id, CategoryUpdateRequest u);

    CategorySummary createCategory(CategoryCreateRequest r);

    void deleteCategory(UUID id);

    ToolSummary createTool(ToolCreateRequest r);

    void deleteTool(UUID id);

    void updateToolTranslations(UUID toolId, ToolTranslationsUpdateRequest u);
}
