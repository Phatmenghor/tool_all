package com.resourcestorage.shared.pagination;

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
 * Search and paging input shared by every list filter.
 * Sorting is not client-controlled: every list is ordered by createdAt (newest first).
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
    @Max(value = 100, message = "Page size cannot exceed 100")
    private Integer pageSize = 15;

    @Size(max = 100, message = "Search text is too long")
    private String search;

    @Pattern(regexp = "^(?i)(ACTIVE|INACTIVE)?$", message = "Status must be ACTIVE or INACTIVE")
    private String status;
}
