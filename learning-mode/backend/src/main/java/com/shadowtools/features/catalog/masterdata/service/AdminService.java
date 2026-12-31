package com.shadowtools.features.catalog.masterdata.service;

import com.shadowtools.features.catalog.masterdata.dto.response.DashboardResponse;
import com.shadowtools.features.catalog.masterdata.dto.response.AdminToolPreviewResponse;

/** Read-only admin views: the dashboard and the staff tool preview. */
public interface AdminService {

    /** Aggregates category, account, processing and feedback metrics for the dashboard. */
    DashboardResponse dashboard();

    /**
     * Staff preview of ANY non-deleted tool (also PLANNED / unpublished / disabled): detail + guide
     * content + availability flags.
     */
    AdminToolPreviewResponse previewTool(String slug, String locale);
}
