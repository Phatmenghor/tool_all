package com.shadowtools.features.engagement.feedback.controller;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.features.engagement.feedback.dto.request.FeedbackCreateRequest;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackReceipt;
import com.shadowtools.features.engagement.feedback.service.FeedbackService;
import com.shadowtools.shared.dto.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Anyone (signed in or not) can send feedback about a tool. Protected by the global per-IP rate
 * limit and a honeypot field.
 */
@RestController
@RequestMapping(ApiPaths.PUBLIC_FEEDBACK)
@RequiredArgsConstructor
public class PublicFeedbackController {

    private final FeedbackService feedbackService;

    @PostMapping
    public ResponseEntity<ApiResponse<FeedbackReceipt>> submit(
            @Valid @RequestBody FeedbackCreateRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Thanks! Your feedback was sent", feedbackService.submit(body)));
    }
}
