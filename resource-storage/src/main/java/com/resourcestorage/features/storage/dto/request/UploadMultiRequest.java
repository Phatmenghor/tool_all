package com.resourcestorage.features.storage.dto.request;

import jakarta.validation.constraints.NotNull;

import lombok.Value;

import org.springframework.web.multipart.MultipartFile;

/** One image that is stored in all three sizes: sm, md and o. */
@Value
public class UploadMultiRequest {
    @NotNull MultipartFile file;
}
