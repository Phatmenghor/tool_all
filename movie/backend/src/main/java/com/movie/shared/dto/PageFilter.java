package com.movie.shared.dto;

import com.fasterxml.jackson.annotation.JsonAlias;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import lombok.Data;

/** Search, one-based paging and sorting shared by every admin list endpoint ({@code /all}). */
@Data
public abstract class PageFilter {
    public static final int DEFAULT_PAGE_SIZE = 15;
    public static final int MAX_PAGE_SIZE = 100;

    @Size(max = 100, message = "Search text is too long")
    private String search = "";

    @Min(value = 1, message = "Page number must be at least 1")
    private Integer pageNo = 1;

    @Min(value = 1, message = "Page size must be at least 1")
    @Max(value = MAX_PAGE_SIZE, message = "Page size cannot exceed 100")
    private Integer pageSize = DEFAULT_PAGE_SIZE;

    @Size(max = 40)
    @Pattern(regexp = "^[A-Za-z0-9_.]*$", message = "Invalid sort field")
    @JsonAlias("sortField")
    private String sortBy = "createdAt";

    @Pattern(regexp = "^(?i)(ASC|DESC)?$", message = "Sort direction must be ASC or DESC")
    @JsonAlias("sortOrder")
    private String sortDirection = "DESC";
}
