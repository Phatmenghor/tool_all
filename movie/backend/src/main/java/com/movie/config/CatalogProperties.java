package com.movie.config;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

import lombok.Getter;
import lombok.Setter;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** Public catalog sizes and the group names that fill the home rows ({@code app.catalog}). */
@Getter
@Setter
@Validated
@ConfigurationProperties("app.catalog")
public class CatalogProperties {
    @Min(1)
    @Max(100)
    private int publicPageSize;

    @Min(1)
    @Max(100)
    private int featuredSize;

    @Min(1)
    @Max(100)
    private int trendingSize;

    @Min(1)
    @Max(100)
    private int rowSize;

    @NotBlank private String featuredGroup;
    @NotBlank private String trendingGroup;
}
