package com.movie.features.middleware.files.dto.request;

import lombok.Value;

import org.springframework.web.multipart.MultipartFile;

@Value
public class FileUploadRequest {
    MultipartFile file;

    String variants;
}
