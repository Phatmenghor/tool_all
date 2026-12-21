package com.shadowtools.enums;

import lombok.Getter;

/** Represents the active or inactive state of an account record. */
@Getter
public enum Status {
    ACTIVE("Active"),
    INACTIVE("Inactive");

    private final String description;

    Status(String description) {
        this.description = description;
    }

    public boolean isActive() {
        return this == ACTIVE;
    }

    public boolean isInactive() {
        return this == INACTIVE;
    }
}
