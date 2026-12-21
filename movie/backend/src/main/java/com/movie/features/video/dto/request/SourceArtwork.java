package com.movie.features.video.dto.request;

import static com.movie.features.middleware.files.constant.FileHttp.MAX_IMAGE_PATH_LENGTH;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import lombok.Value;

/** A link returned by the Files API. An empty string removes the artwork. */
@Value
public class SourceArtwork {
    @NotNull
    @Size(max = MAX_IMAGE_PATH_LENGTH)
    String image_url;
}
