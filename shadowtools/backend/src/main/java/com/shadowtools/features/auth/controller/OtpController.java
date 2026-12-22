package com.shadowtools.features.auth.controller;

import com.shadowtools.features.auth.dto.request.OtpSendRequest;
import com.shadowtools.features.auth.dto.request.OtpVerifyRequest;
import com.shadowtools.features.auth.dto.response.OtpSendResponse;
import com.shadowtools.features.auth.dto.response.OtpVerifyResponse;
import com.shadowtools.features.auth.service.OtpService;
import com.shadowtools.shared.dto.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Standalone OTP endpoints for testing real email delivery. Only mapped while
 * app.otp.expose-test-endpoints=true (local / test).
 */
@RestController
@RequestMapping("/api/v1/auth/otp")
@ConditionalOnProperty(name = "app.otp.expose-test-endpoints", havingValue = "true")
@RequiredArgsConstructor
public class OtpController {

    private final OtpService otpService;

    @PostMapping("/send")
    public ResponseEntity<ApiResponse<OtpSendResponse>> send(
            @Valid @RequestBody OtpSendRequest request) {
        return ResponseEntity.ok(
                ApiResponse.success("Verification code sent", otpService.send(request)));
    }

    @PostMapping("/verify")
    public ResponseEntity<ApiResponse<OtpVerifyResponse>> verify(
            @Valid @RequestBody OtpVerifyRequest request) {
        return ResponseEntity.ok(
                ApiResponse.success("Code verified", otpService.verify(request)));
    }
}
