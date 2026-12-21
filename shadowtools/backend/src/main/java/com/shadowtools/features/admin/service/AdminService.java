package com.shadowtools.features.admin.service;

import com.shadowtools.features.admin.dto.AdminDtos.DashboardResponse;
import com.shadowtools.features.catalog.dto.CatalogDtos.AdminToolPreviewResponse;

/** Read-only admin views: the dashboard and the staff tool preview. */
public interface AdminService {

    /** Aggregates catalog, account, processing and feedback metrics for the dashboard. */
    DashboardResponse dashboard();

    /**
     * Staff preview of ANY non-deleted tool (also PLANNED / unpublished / disabled): detail + guide
     * content + availability flags.
     */
    AdminToolPreviewResponse previewTool(String slug, String locale);
}
