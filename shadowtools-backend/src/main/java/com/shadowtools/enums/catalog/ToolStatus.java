package com.shadowtools.enums.catalog;

/** Lifecycle of a tool. Only IMPLEMENTED / TESTED / READY tools can process files. */
public enum ToolStatus {
    PLANNED, DESIGNED, IN_PROGRESS, IMPLEMENTED, TESTED, READY, BLOCKED;

    public boolean isUsable() { return this == IMPLEMENTED || this == TESTED || this == READY; }
}
