package com.resourcestorage.shared.constant;

import java.util.Set;

public final class ImageFormats {
    public static final Set<String> ACCEPTED = Set.of("jpeg", "jpg", "png", "webp");
    public static final String JPEG = "jpeg";
    public static final String JPG = "jpg";
    public static final String JPEG_CONTENT_TYPE = "image/jpeg";
    public static final String CONTENT_TYPE_PREFIX = "image/";
    public static final String JPG_SUFFIX = ".jpg";

    private ImageFormats() {}
}
