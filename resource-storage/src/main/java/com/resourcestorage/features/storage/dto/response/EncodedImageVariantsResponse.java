package com.resourcestorage.features.storage.dto.response;

import lombok.Value;

@Value
public class EncodedImageVariantsResponse {
    EncodedImageResponse primary;
    EncodedImageResponse small;
    EncodedImageResponse original;
}
