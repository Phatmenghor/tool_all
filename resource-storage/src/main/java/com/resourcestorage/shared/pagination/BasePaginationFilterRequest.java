package com.resourcestorage.shared.pagination;

import com.resourcestorage.shared.constant.Limits;
import com.resourcestorage.shared.constant.Patterns;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

/**
 * Search and paging input shared by every list filter. Sorting is not client-controlled: every list
 * is ordered by createdAt (newest first).
 */
@Data
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
public class BasePaginationFilterRequest {

    @Builder.Default
    @Min(value = 1, message = "Page number must be at least 1")
    private Integer pageNo = 1;

    @Builder.Default
    @Min(value = 1, message = "Page size must be at least 1")
    @Max(value = Limits.PAGE_SIZE_MAX, message = "Page size cannot exceed 100")
    private Integer pageSize = Limits.PAGE_SIZE_DEFAULT;

    @Size(max = Limits.SEARCH_MAX, message = "Search text is too long")
    private String search;

    @Pattern(regexp = Patterns.OPTIONAL_PROJECT_STATUS, message = "Status must be ACTIVE or INACTIVE")
    private String status;
}
