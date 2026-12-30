package com.shadowtools.enums;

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

    /** Checks whether the category status permits a tool to be offered. */
    public boolean isUsable() {
        return this == READY || this == IMPLEMENTED || this == TESTED;
    }
}
