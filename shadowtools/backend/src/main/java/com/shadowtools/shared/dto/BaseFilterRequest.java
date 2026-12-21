package com.shadowtools.shared.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Min;
import lombok.Data;

/** Common pagination, ordering and search request fields. */
@Data
public abstract class BaseFilterRequest {

    @Size(max = 100, message = "Search text is too long")
    private String search = "";

    @Min(value = 1, message = "Page number must be at least 1")
    private Integer pageNo = 1;

    @Min(value = 1, message = "Page size must be at least 1")
    @Max(value = 100, message = "Page size cannot exceed 100")
    private Integer pageSize = 15;

    @Size(max = 40)
    @Pattern(regexp = "^[A-Za-z0-9_.]*$", message = "Invalid sort field")
    private String sortBy = "createdAt";

    @Pattern(regexp = "^(?i)(ASC|DESC)?$", message = "Sort direction must be ASC or DESC")
    private String sortDirection = "DESC";
}
