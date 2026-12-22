package com.movie.features.masterdata.dto.response;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import lombok.Value;

import java.math.BigDecimal;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
@Value
public class MovieResponse {
    UUID id;
    String title;
    BigDecimal rating;
    String thumbnail_url;
    String provider;
    String video_url;
    String embed_url;
    String external_video_id;
    Integer duration_seconds;
    UUID category_id;
    String category;
    String category_km;
    UUID movie_type_id;
    String movie_type;
    String movie_type_km;
    UUID group_id;
    String group;
    String group_km;
}
