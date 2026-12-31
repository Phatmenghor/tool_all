package com.resourcestorage.features.storage.dto.request;

import com.resourcestorage.shared.constant.Patterns;
import com.resourcestorage.shared.enums.ImageSize;

import jakarta.validation.constraints.Pattern;

import lombok.Value;

/** Optional {@code ?size=} of a public image link; missing means medium. */
@Value
public class ImageQueryRequest {
    @Pattern(regexp = Patterns.IMAGE_SIZE_PARAM)
    String size;

    public ImageSize requestedSize() {
        return switch (size) {
            case "small", "sm" -> ImageSize.SMALL;
            case "original", "o" -> ImageSize.ORIGINAL;
            case null, default -> ImageSize.MEDIUM;
        };
    }
}
