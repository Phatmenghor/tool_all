package com.movie.features.middleware.media.dto.request;

import jakarta.validation.constraints.NotNull;

import lombok.Value;

import org.springframework.web.multipart.MultipartFile;

/** One image that Resource Storage stores in all three sizes. */
@Value
public class MediaMultiUploadRequest {
    @NotNull MultipartFile file;
}
