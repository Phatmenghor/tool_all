package com.resourcestorage.shared.pagination;

import com.fasterxml.jackson.annotation.JsonAlias;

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
 * Common filter, sort and paging input. Every list filter DTO extends it so that controllers,
 * services and {@link PaginationUtils} handle search, sort and pages the same way everywhere.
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

    @Builder.Default
    @Size(max = 40)
    @Pattern(regexp = "^[A-Za-z0-9_.]*$", message = "Invalid sort field")
    @JsonAlias("sortField")
    private String sortBy = "createdAt";

    @Builder.Default
    @Pattern(regexp = "^(?i)(ASC|DESC)?$", message = "Sort direction must be ASC or DESC")
    @JsonAlias("sortOrder")
    private String sortDirection = "DESC";
}
