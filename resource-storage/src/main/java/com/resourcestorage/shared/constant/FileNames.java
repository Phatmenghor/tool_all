package com.resourcestorage.shared.constant;

import java.util.Set;

public final class FileNames {
    public static final String PROJECT_CODE = "[a-z][a-z0-9-]{0,31}";
    private static final Set<String> RESERVED_DIRECTORIES =
            Set.of("images", "metadata", "photos", "videos");

    public static boolean reservedProjectCode(String code) {
        return RESERVED_DIRECTORIES.contains(code);
    }

    private FileNames() {}
}
