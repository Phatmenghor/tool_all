package com.shadowtools.features.testing.service;

import com.shadowtools.features.testing.dto.filter.TestFilterRequest;
import com.shadowtools.features.testing.dto.request.ManualReviewRequest;
import com.shadowtools.features.testing.dto.request.TestBulkRequest;
import com.shadowtools.features.testing.dto.response.TestBulkResult;
import com.shadowtools.features.testing.dto.response.TestDetail;
import com.shadowtools.features.testing.dto.response.TestHistoryEntry;
import com.shadowtools.features.testing.dto.response.TestImportResult;
import com.shadowtools.features.testing.dto.response.TestRow;
import com.shadowtools.features.testing.dto.response.TestStats;
import com.shadowtools.features.testing.models.ToolTestAttachment;
import com.shadowtools.shared.dto.PaginationResponse;
import java.util.List;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;

/** Manual and automated test management of tools. */
public interface ToolTestingService {
    PaginationResponse<TestRow> search(TestFilterRequest filter);

    TestStats stats(TestFilterRequest filter);

    TestDetail detail(UUID toolId);

    List<TestHistoryEntry> history(UUID toolId);

    TestRow review(UUID toolId, ManualReviewRequest request);

    void attach(UUID toolId, MultipartFile file);

    ToolTestAttachment attachment(UUID toolId);

    TestBulkResult bulk(TestBulkRequest request);

    TestImportResult importEvidence();

    byte[] exportCsv(TestFilterRequest filter);
}
