package com.movie.features.middleware.media.dto.request;

import lombok.Value;

import org.springframework.web.multipart.MultipartFile;

/** One image that Resource Storage stores in all three sizes. */
@Value
public class MediaMultiUploadRequest {
    MultipartFile file;
}
