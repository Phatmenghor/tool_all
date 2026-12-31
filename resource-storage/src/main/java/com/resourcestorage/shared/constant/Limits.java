package com.resourcestorage.shared.constant;

public final class Limits {
    public static final int PROJECT_NAME_MAX = 120;
    public static final int PROJECT_KEY_COLUMN_MAX = 255;
    public static final int PROJECT_KEY_MIN = 32;
    public static final int PROJECT_KEY_MAX = 256;
    public static final int PROJECT_CODE_MAX = 32;
    public static final int PROJECT_KEY_BYTES = 32;

    public static final int PAGE_SIZE_DEFAULT = 15;
    public static final int PAGE_SIZE_MAX = 100;
    public static final int SEARCH_MAX = 100;

    public static final int FILENAME_MAX = 200;
    public static final int IMAGE_SMALL_EDGE = 320;
    public static final int IMAGE_LARGE_EDGE = 1600;
    public static final long BYTES_PER_MB = 1024L * 1024L;
    public static final int IMAGE_CACHE_DAYS = 365;

    private Limits() {}
}
