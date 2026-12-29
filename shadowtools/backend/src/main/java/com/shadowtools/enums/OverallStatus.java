package com.shadowtools.enums;

/** Computed verification status; never set by a client. */
public enum OverallStatus {
    FULLY_VERIFIED, MANUAL_PENDING, FAILED, PARTIAL, PENDING, RETEST_REQUIRED, BLOCKED
}
