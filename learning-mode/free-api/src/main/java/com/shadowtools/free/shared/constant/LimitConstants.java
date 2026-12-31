package com.shadowtools.free.shared.constant;

/** Size limits shared by uploads and usage reports. */
public final class LimitConstants {

    /** Most image bytes one API key may keep in its sandbox (50 MB). */
    public static final long MAX_STORAGE_BYTES = 50L * 1024 * 1024;

    /** Largest image upload accepted (5 MB). */
    public static final long MAX_UPLOAD_BYTES = 5L * 1024 * 1024;

    private LimitConstants() {}
}
