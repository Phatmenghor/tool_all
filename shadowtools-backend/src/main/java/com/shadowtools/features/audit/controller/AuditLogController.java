package com.shadowtools.features.audit.controller;

import com.shadowtools.features.audit.dto.filter.AuditLogFilterRequest;
import com.shadowtools.features.audit.dto.response.AuditLogResponse;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.shared.constants.RoleConstants;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/audit-logs")
@RequiredArgsConstructor
@PreAuthorize(RoleConstants.ADMIN_ONLY)
public class AuditLogController {

    private final AuditLogService auditLogService;

    @PostMapping("/all")
    public ResponseEntity<ApiResponse<PaginationResponse<AuditLogResponse>>> getAll(@Valid @RequestBody AuditLogFilterRequest filter) {
        return ResponseEntity.ok(ApiResponse.success("Audit logs retrieved successfully", auditLogService.getAll(filter)));
    }
}
