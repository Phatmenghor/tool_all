package com.shadowtools.features.catalog.controller;

import com.shadowtools.features.catalog.dto.ToolContentDtos.*;
import com.shadowtools.features.catalog.service.ToolContentService;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** Exposes public guides and administrator guide editing endpoints. */
@RestController
@RequiredArgsConstructor
@Validated
public class ToolContentController {

    private final ToolContentService contentService;

    @GetMapping("/api/v1/public/categories/{slug}/groups")
    public ResponseEntity<ApiResponse<List<GroupResponse>>> publicGroups(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 80) String slug) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Groups retrieved successfully", contentService.getGroups(slug)));
    }

    @GetMapping("/api/v1/public/tools/{slug}/content")
    public ResponseEntity<ApiResponse<ToolContentResponse>> publicContent(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100)
                    String slug) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool content retrieved successfully",
                        contentService.getPublicContent(slug)));
    }

    @PutMapping("/api/v1/admin/tools/{id}/sections")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<SectionDto>> saveSection(
            @PathVariable UUID id, @Valid @RequestBody SectionDto body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Section saved successfully", contentService.saveSection(id, body)));
    }

    @DeleteMapping("/api/v1/admin/tools/{id}/sections/{sectionId}")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<Void>> deleteSection(
            @PathVariable UUID id, @PathVariable UUID sectionId) {
        contentService.deleteSection(id, sectionId);
        return ResponseEntity.ok(ApiResponse.success("Section deleted successfully"));
    }

    @PutMapping("/api/v1/admin/tools/{id}/sections/reorder")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<Void>> reorderSections(
            @PathVariable UUID id, @Valid @RequestBody ReorderRequest body) {
        contentService.reorderSections(id, body.getOrderedIds());
        return ResponseEntity.ok(ApiResponse.success("Sections reordered successfully"));
    }

    @PutMapping("/api/v1/admin/tools/{id}/faqs")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<FaqItemDto>> saveFaq(
            @PathVariable UUID id, @Valid @RequestBody FaqItemDto body) {
        return ResponseEntity.ok(
                ApiResponse.success("FAQ saved successfully", contentService.saveFaq(id, body)));
    }

    @DeleteMapping("/api/v1/admin/tools/{id}/faqs/{faqId}")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<Void>> deleteFaq(
            @PathVariable UUID id, @PathVariable UUID faqId) {
        contentService.deleteFaq(id, faqId);
        return ResponseEntity.ok(ApiResponse.success("FAQ deleted successfully"));
    }

    @PutMapping("/api/v1/admin/tools/{id}/faqs/reorder")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<Void>> reorderFaqs(
            @PathVariable UUID id, @Valid @RequestBody ReorderRequest body) {
        contentService.reorderFaqs(id, body.getOrderedIds());
        return ResponseEntity.ok(ApiResponse.success("FAQs reordered successfully"));
    }
}
