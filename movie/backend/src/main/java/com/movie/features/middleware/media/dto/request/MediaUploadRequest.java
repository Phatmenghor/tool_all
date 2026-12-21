package com.movie.features.middleware.media.dto.request;

import lombok.Value;

import org.springframework.web.multipart.MultipartFile;

@Value
public class MediaUploadRequest {
    MultipartFile file;

    String variants;
}
