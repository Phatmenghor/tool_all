package com.shadowtools.features.feedback.controller;

import com.shadowtools.features.feedback.dto.FeedbackDtos.*;
import com.shadowtools.features.feedback.service.FeedbackService;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/** Exposes the feedback inbox, moderation and statistics endpoints. */
@RestController
@RequestMapping("/api/v1/admin/feedback")
@RequiredArgsConstructor
@PreAuthorize(Access.ADMIN)
public class AdminFeedbackController {

    private final FeedbackService feedbackService;

    @PostMapping("/all")
    public ResponseEntity<ApiResponse<PaginationResponse<FeedbackResponse>>> getAll(
            @Valid @RequestBody FeedbackFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Feedback retrieved successfully", feedbackService.getAll(filter)));
    }

    @GetMapping("/stats")
    public ResponseEntity<ApiResponse<FeedbackStatsResponse>> stats() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Feedback stats retrieved successfully", feedbackService.stats()));
    }

    @GetMapping("/unread-count")
    public ResponseEntity<ApiResponse<Long>> unreadCount() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Unread count retrieved successfully", feedbackService.unreadCount()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<FeedbackResponse>> getById(@PathVariable UUID id) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Feedback retrieved successfully", feedbackService.getById(id)));
    }

    @GetMapping("/{id}/history")
    public ResponseEntity<ApiResponse<java.util.List<FeedbackHistoryResponse>>> history(
            @PathVariable UUID id) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Feedback history retrieved successfully", feedbackService.history(id)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<FeedbackResponse>> update(
            @PathVariable UUID id, @Valid @RequestBody FeedbackUpdateRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Feedback updated successfully", feedbackService.update(id, body)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<FeedbackResponse>> delete(@PathVariable UUID id) {
        return ResponseEntity.ok(
                ApiResponse.success("Feedback deleted successfully", feedbackService.delete(id)));
    }
}
