package com.shadowtools.features.middleware.files.constants;

/** Wire-level names of the Resource Storage API. */
public final class MediaHttp {
    public static final String API_PATH = "/api/v1/media";
    public static final String UPLOAD = API_PATH + "/upload";
    public static final String UPLOAD_MULTI = API_PATH + "/upload/multi";
    public static final String DELETE = API_PATH + "/{id}";
    public static final String PROJECT_KEY = "X-Project-Key";
    public static final String FILE_PART = "file";
    public static final String VARIANTS_PART = "variants";

    /** Stored paths look like {@code /media/<project>/<yyyy-MM>/<uuid>}. */
    public static final String PATH_PREFIX = "/media/";

    public static final String SIZE_SMALL = "sm";
    public static final String SIZE_MEDIUM = "md";
    public static final String SIZE_ORIGINAL = "o";

    private MediaHttp() {}
}
