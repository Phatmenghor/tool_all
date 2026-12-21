package com.movie.features.masterdata.dto.filter;

import jakarta.validation.constraints.Positive;

import lombok.Data;

/** Optional classification filters for the curated homepage sections. */
@Data
public class MovieHomeFilter {
    @Positive private Long categoryId;
    @Positive private Long movieTypeId;
    @Positive private Long groupId;
}
