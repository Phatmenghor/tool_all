package com.shadowtools.free.features.sandbox.service;

import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;

/** Contract of DashboardService; see DashboardServiceImpl. */
public interface DashboardService {

    ResponseEntity<? extends ApiResponse<?>> dashboard(long box, String module, String metric);

    ResponseEntity<? extends ApiResponse<?>> execute(String module, String metric, HttpServletRequest request);
}
