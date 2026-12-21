package com.movie.shared.enums;

/**
 * Life-cycle state shared by every entity that can be switched off: {@code ACTIVE} is usable,
 * {@code INACTIVE} is hidden or disabled by choice, {@code LOCKED} is blocked by an administrator.
 */
public enum EntityStatus {
    ACTIVE,
    INACTIVE,
    LOCKED;

    /** True only for {@link #ACTIVE}. */
    public boolean isActive() {
        return this == ACTIVE;
    }
}
