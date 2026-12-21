package com.movie.features.middleware.media.dto.request;

import jakarta.validation.constraints.NotNull;

import lombok.Value;

import org.springframework.web.multipart.MultipartFile;

@Value
public class MediaUploadRequest {
    @NotNull MultipartFile file;

    VariantMode variants;
}
