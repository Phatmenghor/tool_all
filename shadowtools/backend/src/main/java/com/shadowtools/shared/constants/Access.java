package com.shadowtools.shared.constants;

/**
 * The only access rule on the backend: customers have the USER role and sign in on the public site;
 * every other (dynamic) role is a staff role with admin-console access.
 */
public final class Access {
    private Access() {}

    /** Role of public customers (seeded system role). */
    public static final String CUSTOMER_ROLE = "USER";

    /** Authority granted to every user whose role is a staff role. */
    public static final String ADMIN_AUTHORITY = "ADMIN_ACCESS";

    /** SpEL for @PreAuthorize on admin endpoints. */
    public static final String ADMIN = "hasAuthority('ADMIN_ACCESS')";
}
