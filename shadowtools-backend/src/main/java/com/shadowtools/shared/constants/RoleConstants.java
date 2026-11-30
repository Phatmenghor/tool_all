package com.shadowtools.shared.constants;

public final class RoleConstants {
    private RoleConstants() {}

    public static final String ADMIN = "ADMIN";
    public static final String EDITOR = "EDITOR";
    public static final String USER = "USER";

    /** SpEL used by {@code @PreAuthorize} on content-management endpoints. */
    public static final String STAFF = "hasAnyRole('ADMIN','EDITOR')";
    public static final String ADMIN_ONLY = "hasRole('ADMIN')";
}
