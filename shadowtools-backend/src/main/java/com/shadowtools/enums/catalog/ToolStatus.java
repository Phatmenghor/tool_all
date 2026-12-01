package com.shadowtools.enums.catalog;

/** Lifecycle of a tool. Only READY (and legacy IMPLEMENTED / TESTED) tools can process files. */
public enum ToolStatus {
    PLANNED,
    CONFIGURATION_INCOMPLETE,
    ENGINE_UNAVAILABLE,
    READY,
    DESIGNED,
    IN_PROGRESS,
    IMPLEMENTED,
    TESTED,
    BLOCKED;

    public boolean isUsable() {
        return this == READY || this == IMPLEMENTED || this == TESTED;
    }
}
