package com.shadowtools.free.features.sandbox.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Contract of DashboardService; see DashboardServiceImpl. */
public interface DashboardService {

    ResponseEntity<? extends ApiResponse<?>> dashboard(long box, String module, String metric);

    ResponseEntity<? extends ApiResponse<?>> execute(String module, String metric, HttpServletRequest request);
}
