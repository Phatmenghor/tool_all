package com.shadowtools.features.usage.controller;

import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.usage.service.UsageService;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Optional;

@RestController
@RequestMapping("/api/v1/public/usage")
@RequiredArgsConstructor
public class UsageController {

    private final UsageService usageService;
    private final SecurityUtils securityUtils;

    /** Today's allowance for the caller (signed-in user, or the anonymous visitor behind this IP). */
    @GetMapping
    public ResponseEntity<ApiResponse<UsageService.Snapshot>> mine(HttpServletRequest request) {
        Optional<User> user = securityUtils.getCurrentUserOptional();
        return ResponseEntity.ok(ApiResponse.success("Usage retrieved successfully", usageService.snapshot(user, ClientIpUtils.getClientIp(request))));
    }
}
