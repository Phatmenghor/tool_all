package com.shadowtools.features.testing.service;

import com.shadowtools.features.testing.dto.filter.TestFilterRequest;
import com.shadowtools.features.testing.dto.request.ManualReviewRequest;
import com.shadowtools.features.testing.dto.request.TestBulkRequest;
import com.shadowtools.features.testing.dto.response.TestBulkResult;
import com.shadowtools.features.testing.dto.response.TestDetail;
import com.shadowtools.features.testing.dto.response.TestImportResult;
import com.shadowtools.features.testing.dto.response.TestRow;
import com.shadowtools.shared.dto.PaginationResponse;
import java.util.UUID;

/** Manual and automated test management of tools. */
public interface ToolTestingService {
    PaginationResponse<TestRow> search(TestFilterRequest filter);

    TestDetail detail(UUID toolId);

    TestRow review(UUID toolId, ManualReviewRequest request);

    TestBulkResult bulk(TestBulkRequest request);

    TestImportResult importEvidence();
}
