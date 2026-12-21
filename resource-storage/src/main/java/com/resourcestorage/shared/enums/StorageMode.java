package com.resourcestorage.shared.enums;

/** Where image bytes are kept. */
public enum StorageMode {
    /** Alias of {@link #FILESYSTEM}, kept for existing deployments. */
    FILE,
    /** One file per image size on disk. */
    FILESYSTEM,
    /** One base64 row per image size in the database. */
    DATABASE
}
