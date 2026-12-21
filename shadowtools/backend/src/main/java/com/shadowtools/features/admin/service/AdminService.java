package com.shadowtools.features.admin.service;

import com.shadowtools.enums.JobStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.dto.AdminDtos.DashboardResponse;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.catalog.dto.CatalogDtos.AdminToolPreviewResponse;
import com.shadowtools.features.catalog.dto.CatalogDtos.ToolDetail;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.service.CatalogService;
import com.shadowtools.features.catalog.service.ToolContentService;
import com.shadowtools.features.catalog.service.ToolUsability;
import com.shadowtools.features.jobs.repository.ProcessingJobRepository;
import com.shadowtools.features.jobs.service.WorkerClient;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Read-only admin views: the dashboard and the staff tool preview. */
public interface AdminService {

    DashboardResponse dashboard();

    /** Staff preview of ANY non-deleted tool (also PLANNED / unpublished / disabled): detail + guide content + availability flags. */
    AdminToolPreviewResponse previewTool(String slug, String locale);
}
