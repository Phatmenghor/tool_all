package com.shadowtools.features.masterdata.service;

import com.shadowtools.features.masterdata.dto.request.CatalogCreateRequest;
import com.shadowtools.features.masterdata.dto.filter.CatalogFilterRequest;
import com.shadowtools.features.masterdata.dto.response.CatalogSummary;
import com.shadowtools.features.masterdata.dto.request.CatalogUpdateRequest;
import com.shadowtools.features.masterdata.dto.response.SitemapEntryResponse;
import com.shadowtools.features.masterdata.dto.request.ToolCreateRequest;
import com.shadowtools.features.masterdata.dto.response.ToolDetail;
import com.shadowtools.features.masterdata.dto.filter.ToolFilterRequest;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.dto.response.ToolTranslationDto;
import com.shadowtools.features.masterdata.dto.request.ToolTranslationsUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolUpdateRequest;
import com.shadowtools.shared.dto.PaginationResponse;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Defines public catalog reads and administrator catalog operations. */
public interface CatalogService {

    /** Lists public catalogs with at least one publicly configured tool. */
    List<CatalogSummary> getCatalogs();

    /** Lists public catalogs with at least one publicly configured tool. */
    List<CatalogSummary> getCatalogs(String locale);

    /** Lists top-level catalogs regardless of public visibility. */
    List<CatalogSummary> getAllCatalogsForAdmin();

    /** Searches catalog tools, with broader visibility for administrators. */
    PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin);

    /** Searches catalog tools, with broader visibility for administrators. */
    PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin, String locale);

    /** Returns localized public detail for a configured tool. */
    ToolDetail getTool(String slug);

    /** Returns localized public detail for a configured tool. */
    ToolDetail getTool(String slug, String locale);

    /** Returns localized preview detail for a non-deleted tool. */
    ToolDetail getToolForAdmin(String slug, String locale);

    /** Lists popular tools using persisted usage and the requested locale. */
    List<ToolSummary> getPopular(int limit);

    /** Lists popular tools using persisted usage and the requested locale. */
    List<ToolSummary> getPopular(int limit, String locale);

    /** Lists recently created tools in the requested locale. */
    List<ToolSummary> getRecent(int limit);

    /** Lists recently created tools in the requested locale. */
    List<ToolSummary> getRecent(int limit, String locale);

    /** Returns indexable public tool routes and modification dates. */
    List<SitemapEntryResponse> getSitemapEntries();

    PaginationResponse<CatalogSummary> searchCatalogs(CatalogFilterRequest f);

    /** Returns administrator detail for a single non-deleted tool. */
    ToolSummary getToolById(UUID id);

    /** Returns administrator detail for a single non-deleted catalog. */
    CatalogSummary getCatalogById(UUID id);

    /** Loads editable English and Khmer metadata. */
    Map<String, ToolTranslationDto> getToolTranslations(UUID toolId);

    /** Lists public catalogs with at least one publicly configured tool. */
    List<CatalogSummary> getCatalogs(String locale, String search);

    ToolSummary updateTool(UUID id, ToolUpdateRequest u);

    CatalogSummary updateCatalog(UUID id, CatalogUpdateRequest u);

    CatalogSummary createCatalog(CatalogCreateRequest r);

    /** Soft-deletes an existing catalog after checking that it is empty. */
    void deleteCatalog(UUID id);

    ToolSummary createTool(ToolCreateRequest r);

    /** Soft-deletes an existing tool and invalidates affected catalog caches. */
    void deleteTool(UUID id);

    /** Updates editable locales and refreshes the catalog caches. */
    void updateToolTranslations(UUID toolId, ToolTranslationsUpdateRequest u);
}
