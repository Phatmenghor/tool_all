package com.movie.features.masterdata.dto.filter;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import lombok.Value;

/** Public movie list query: text and association filters plus a zero-based page. */
@Value
public class MovieQuery {
    @Size(max = 200)
    String q;

    @Positive Long category;
    @Positive Long movieType;
    @Positive Long group;

    @Min(0)
    @Max(100000)
    Integer page;

    /** Null text and page become an empty search and the first page. */
    public MovieQuery(String q, Long category, Long movieType, Long group, Integer page) {
        this.q = q == null ? "" : q;
        this.category = category;
        this.movieType = movieType;
        this.group = group;
        this.page = page == null ? 0 : page;
    }
}
