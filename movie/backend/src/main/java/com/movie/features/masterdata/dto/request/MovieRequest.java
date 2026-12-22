package com.movie.features.masterdata.dto.request;

import static com.movie.features.middleware.files.constant.FileHttp.MAX_IMAGE_PATH_LENGTH;
import static com.movie.shared.constant.CatalogConstants.MAX_MOVIE_TITLE_LENGTH;
import static com.movie.shared.constant.VideoConstants.MAX_VIDEO_URL_LENGTH;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import lombok.Value;

import java.math.BigDecimal;
import java.util.UUID;

@Value
public class MovieRequest {
    @NotBlank
    @Size(max = MAX_MOVIE_TITLE_LENGTH)
    String title;

    @NotNull
    @DecimalMin("0")
    @DecimalMax("10")
    @Digits(integer = 2, fraction = 1)
    BigDecimal rating;

    @Size(max = MAX_IMAGE_PATH_LENGTH)
    String thumbnail_url;

    @Size(max = 20)
    String provider;

    @Size(max = MAX_VIDEO_URL_LENGTH)
    String video_url;

    @Min(0)
    Integer duration_seconds;

    UUID category_id;
    UUID movie_type_id;
    UUID group_id;
}
