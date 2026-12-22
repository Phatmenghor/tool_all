package com.movie.features.masterdata.dto.filter;

import lombok.Data;

import java.util.UUID;

/** Optional classification filters for the curated homepage sections. */
@Data
public class MovieHomeFilter {
    private UUID categoryId;
    private UUID movieTypeId;
    private UUID groupId;
}
