package com.shadowtools.features.catalog.masterdata.controller;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.features.catalog.masterdata.dto.response.FaqItemDto;
import com.shadowtools.features.catalog.masterdata.dto.request.ReorderRequest;
import com.shadowtools.features.catalog.masterdata.dto.response.SectionDto;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolContentResponse;
import com.shadowtools.features.catalog.masterdata.service.ToolContentService;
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

import java.util.UUID;

/** Exposes public guides and administrator guide editing endpoints. */
@RestController
@RequiredArgsConstructor
@Validated
public class ToolContentController {

    private final ToolContentService contentService;

    @GetMapping(ApiPaths.PUBLIC_TOOLS + "/{slug}/content")
    public ResponseEntity<ApiResponse<ToolContentResponse>> publicContent(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100)
                    String slug) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool content retrieved successfully",
                        contentService.getPublicContent(slug)));
    }

    @PutMapping(ApiPaths.ADMIN_TOOLS + "/{id}/sections")
    public ResponseEntity<ApiResponse<SectionDto>> saveSection(
            @PathVariable UUID id, @Valid @RequestBody SectionDto body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Section saved successfully", contentService.saveSection(id, body)));
    }

    @DeleteMapping(ApiPaths.ADMIN_TOOLS + "/{id}/sections/{sectionId}")
    public ResponseEntity<ApiResponse<Void>> deleteSection(
            @PathVariable UUID id, @PathVariable UUID sectionId) {
        contentService.deleteSection(id, sectionId);
        return ResponseEntity.ok(ApiResponse.success("Section deleted successfully"));
    }

    @PutMapping(ApiPaths.ADMIN_TOOLS + "/{id}/sections/reorder")
    public ResponseEntity<ApiResponse<Void>> reorderSections(
            @PathVariable UUID id, @Valid @RequestBody ReorderRequest body) {
        contentService.reorderSections(id, body.getOrderedIds());
        return ResponseEntity.ok(ApiResponse.success("Sections reordered successfully"));
    }

    @PutMapping(ApiPaths.ADMIN_TOOLS + "/{id}/faqs")
    public ResponseEntity<ApiResponse<FaqItemDto>> saveFaq(
            @PathVariable UUID id, @Valid @RequestBody FaqItemDto body) {
        return ResponseEntity.ok(
                ApiResponse.success("FAQ saved successfully", contentService.saveFaq(id, body)));
    }

    @DeleteMapping(ApiPaths.ADMIN_TOOLS + "/{id}/faqs/{faqId}")
    public ResponseEntity<ApiResponse<Void>> deleteFaq(
            @PathVariable UUID id, @PathVariable UUID faqId) {
        contentService.deleteFaq(id, faqId);
        return ResponseEntity.ok(ApiResponse.success("FAQ deleted successfully"));
    }

    @PutMapping(ApiPaths.ADMIN_TOOLS + "/{id}/faqs/reorder")
    public ResponseEntity<ApiResponse<Void>> reorderFaqs(
            @PathVariable UUID id, @Valid @RequestBody ReorderRequest body) {
        contentService.reorderFaqs(id, body.getOrderedIds());
        return ResponseEntity.ok(ApiResponse.success("FAQs reordered successfully"));
    }
}
