package com.movie.features.middleware.files.constant;

import java.util.regex.Pattern;

/** Resource Storage contract: paths, header and multipart field names. */
public final class FileHttp {
    public static final int MAX_IMAGE_PATH_LENGTH = 255;
    public static final String PROJECT_KEY = "X-Project-Key";
    public static final String FILE = "file";
    public static final String VARIANTS = "variants";

    /** Prefix of every stored image path, for example {@code /media/movie/2026-12/<id>}. */
    public static final String IMAGE_PREFIX = "/media/";

    /** Resource Storage image path including the project, month and asset id. */
    public static final Pattern IMAGE_PATH =
            Pattern.compile(IMAGE_PREFIX + "[A-Za-z0-9_-]+/\\d{4}-\\d{2}/[0-9a-fA-F-]{36}");

    private FileHttp() {}
}
