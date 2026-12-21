package com.shadowtools.features.auth.controller;

import com.shadowtools.features.auth.dto.AuthDtos.OtpSendRequest;
import com.shadowtools.features.auth.dto.AuthDtos.OtpVerifyRequest;
import com.shadowtools.features.auth.service.EmailService;
import com.shadowtools.features.auth.service.OtpService;
import com.shadowtools.features.auth.service.OtpService.IssuedOtp;
import com.shadowtools.shared.dto.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Standalone OTP endpoints for testing real email delivery. NOT used by register / forgot-password
 * yet, and only mapped while app.otp.expose-test-endpoints=true (local / test). The code itself is
 * never returned: it only travels by email (or the log when SMTP is unset).
 */
@RestController
@RequestMapping("/api/v1/auth/otp")
@ConditionalOnProperty(name = "app.otp.expose-test-endpoints", havingValue = "true")
@RequiredArgsConstructor
@Slf4j
public class OtpController {

    private final OtpService otpService;
    private final EmailService emailService;

    @PostMapping("/send")
    public ResponseEntity<ApiResponse<Map<String, Object>>> send(
            @Valid @RequestBody OtpSendRequest request) {
        IssuedOtp otp = otpService.issue(request.getEmail(), request.getPurpose());
        String delivery;
        try {
            delivery =
                    emailService.sendOtpEmail(
                            request.getEmail().trim().toLowerCase(),
                            otp.getCode(),
                            request.getPurpose(),
                            otp.getExpiresInSeconds() / 60);
        } catch (RuntimeException e) {
            otpService.discard(
                    request.getEmail(),
                    request.getPurpose()); // nothing was delivered: let the user retry at once
            throw e;
        }
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Verification code sent",
                        Map.of(
                                "sent",
                                true,
                                "expiresInSeconds",
                                otp.getExpiresInSeconds(),
                                "delivery",
                                delivery)));
    }

    @PostMapping("/verify")
    public ResponseEntity<ApiResponse<Map<String, Object>>> verify(
            @Valid @RequestBody OtpVerifyRequest request) {
        otpService.verify(request.getEmail(), request.getCode(), request.getPurpose());
        return ResponseEntity.ok(ApiResponse.success("Code verified", Map.of("verified", true)));
    }
}
