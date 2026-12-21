package com.resourcestorage.features.storage.dto.response;

import lombok.ToString;
import lombok.Value;

@Value
@ToString(onlyExplicitlyIncluded = true)
public class EncodedImageResponse {
    byte[] bytes;
    @ToString.Include String contentType;
}
