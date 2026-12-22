package com.shadowtools.features.masterdata.controller;

import com.shadowtools.features.masterdata.dto.response.FaqItemDto;
import com.shadowtools.features.masterdata.dto.response.GroupResponse;
import com.shadowtools.features.masterdata.dto.request.ReorderRequest;
import com.shadowtools.features.masterdata.dto.response.SectionDto;
import com.shadowtools.features.masterdata.dto.response.ToolContentResponse;
import com.shadowtools.features.masterdata.service.ToolContentService;
import com.shadowtools.shared.dto.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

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
    public ResponseEntity<ApiResponse<SectionDto>> saveSection(
            @PathVariable UUID id, @Valid @RequestBody SectionDto body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Section saved successfully", contentService.saveSection(id, body)));
    }

    @DeleteMapping("/api/v1/admin/tools/{id}/sections/{sectionId}")
    public ResponseEntity<ApiResponse<Void>> deleteSection(
            @PathVariable UUID id, @PathVariable UUID sectionId) {
        contentService.deleteSection(id, sectionId);
        return ResponseEntity.ok(ApiResponse.success("Section deleted successfully"));
    }

    @PutMapping("/api/v1/admin/tools/{id}/sections/reorder")
    public ResponseEntity<ApiResponse<Void>> reorderSections(
            @PathVariable UUID id, @Valid @RequestBody ReorderRequest body) {
        contentService.reorderSections(id, body.getOrderedIds());
        return ResponseEntity.ok(ApiResponse.success("Sections reordered successfully"));
    }

    @PutMapping("/api/v1/admin/tools/{id}/faqs")
    public ResponseEntity<ApiResponse<FaqItemDto>> saveFaq(
            @PathVariable UUID id, @Valid @RequestBody FaqItemDto body) {
        return ResponseEntity.ok(
                ApiResponse.success("FAQ saved successfully", contentService.saveFaq(id, body)));
    }

    @DeleteMapping("/api/v1/admin/tools/{id}/faqs/{faqId}")
    public ResponseEntity<ApiResponse<Void>> deleteFaq(
            @PathVariable UUID id, @PathVariable UUID faqId) {
        contentService.deleteFaq(id, faqId);
        return ResponseEntity.ok(ApiResponse.success("FAQ deleted successfully"));
    }

    @PutMapping("/api/v1/admin/tools/{id}/faqs/reorder")
    public ResponseEntity<ApiResponse<Void>> reorderFaqs(
            @PathVariable UUID id, @Valid @RequestBody ReorderRequest body) {
        contentService.reorderFaqs(id, body.getOrderedIds());
        return ResponseEntity.ok(ApiResponse.success("FAQs reordered successfully"));
    }
}
