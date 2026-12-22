package com.movie.features.masterdata.dto.response;

import lombok.Value;

import java.time.LocalDateTime;
import java.util.UUID;

/** Category as returned by the API. */
@Value
public class CategoryResponse {
    UUID id;
    String name;
    String name_km;
    String description;
    String image_url;
    int sort_order;
    String status;
    LocalDateTime created_at;
    LocalDateTime updated_at;
}
