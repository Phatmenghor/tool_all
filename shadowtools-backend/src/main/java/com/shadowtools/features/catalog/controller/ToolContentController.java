package com.shadowtools.features.catalog.controller;

import com.shadowtools.features.catalog.models.ToolCategory;
import com.shadowtools.features.catalog.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.service.ToolContentService;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@Validated
public class ToolContentController {

    private final ToolContentService contentService;
    private final ToolCategoryRepository categoryRepository;

    public record GroupDto(UUID id, String code, String name, String slug, String icon, String description,
                           int sortOrder, String status, int plannedTools) {}

    public record ReorderRequest(@NotEmpty List<UUID> orderedIds) {}

    @GetMapping("/api/v1/public/categories/{slug}/groups")
    public ResponseEntity<ApiResponse<List<GroupDto>>> publicGroups(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 80) String slug) {
        ToolCategory parent = categoryRepository.findBySlugAndIsDeletedFalse(slug).orElse(null);
        if (parent == null) {
            return ResponseEntity.ok(ApiResponse.success("Groups retrieved successfully", List.of()));
        }
        List<GroupDto> groups = categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                .filter(c -> c.getParent() != null && c.getParent().getId().equals(parent.getId()))
                .map(c -> new GroupDto(c.getId(), c.getCode(), c.getName(), c.getSlug(), c.getIcon(),
                        c.getDescription(), c.getSortOrder(), c.getStatus().name(), c.getPlannedTools()))
                .toList();
        return ResponseEntity.ok(ApiResponse.success("Groups retrieved successfully", groups));
    }

    @GetMapping("/api/v1/public/tools/{slug}/content")
    public ResponseEntity<ApiResponse<ToolContentService.ToolContentDto>> publicContent(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100) String slug) {
        return ResponseEntity.ok(ApiResponse.success("Tool content retrieved successfully", contentService.getPublicContent(slug)));
    }

    @PutMapping("/api/v1/admin/tools/{id}/sections")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<ToolContentService.SectionDto>> saveSection(
            @PathVariable UUID id,
            @Valid @RequestBody ToolContentService.SectionDto body) {
        return ResponseEntity.ok(ApiResponse.success("Section saved successfully", contentService.saveSection(id, body)));
    }

    @DeleteMapping("/api/v1/admin/tools/{id}/sections/{sectionId}")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<Void>> deleteSection(@PathVariable UUID id, @PathVariable UUID sectionId) {
        contentService.deleteSection(id, sectionId);
        return ResponseEntity.ok(ApiResponse.success("Section deleted successfully"));
    }

    @PutMapping("/api/v1/admin/tools/{id}/sections/reorder")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<Void>> reorderSections(@PathVariable UUID id, @Valid @RequestBody ReorderRequest body) {
        contentService.reorderSections(id, body.orderedIds());
        return ResponseEntity.ok(ApiResponse.success("Sections reordered successfully"));
    }

    @PutMapping("/api/v1/admin/tools/{id}/faqs")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<ToolContentService.FaqItemDto>> saveFaq(
            @PathVariable UUID id,
            @Valid @RequestBody ToolContentService.FaqItemDto body) {
        return ResponseEntity.ok(ApiResponse.success("FAQ saved successfully", contentService.saveFaq(id, body)));
    }

    @DeleteMapping("/api/v1/admin/tools/{id}/faqs/{faqId}")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<Void>> deleteFaq(@PathVariable UUID id, @PathVariable UUID faqId) {
        contentService.deleteFaq(id, faqId);
        return ResponseEntity.ok(ApiResponse.success("FAQ deleted successfully"));
    }

    @PutMapping("/api/v1/admin/tools/{id}/faqs/reorder")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<Void>> reorderFaqs(@PathVariable UUID id, @Valid @RequestBody ReorderRequest body) {
        contentService.reorderFaqs(id, body.orderedIds());
        return ResponseEntity.ok(ApiResponse.success("FAQs reordered successfully"));
    }
}
