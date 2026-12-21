package com.movie.features.masterdata.dto.response;

import lombok.Value;

import java.time.LocalDateTime;
import java.util.UUID;

/** Movie group as returned by the API. */
@Value
public class MovieGroupResponse {
    long id;
    UUID public_id;
    String name;
    String name_km;
    String description;
    int sort_order;
    String status;
    LocalDateTime created_at;
    LocalDateTime updated_at;
}
