package com.shadowtools.features.catalog.masterdata.controller;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.features.catalog.masterdata.dto.response.DashboardResponse;
import com.shadowtools.features.catalog.masterdata.service.AdminService;
import com.shadowtools.shared.dto.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Exposes administrator dashboard metrics. */
@RestController
@RequestMapping(ApiPaths.ADMIN_DASHBOARD)
@RequiredArgsConstructor
public class AdminDashboardController {

    private final AdminService adminService;

    @GetMapping
    public ResponseEntity<ApiResponse<DashboardResponse>> dashboard() {
        return ResponseEntity.ok(
                ApiResponse.success("Dashboard retrieved successfully", adminService.dashboard()));
    }
}
