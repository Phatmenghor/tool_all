package com.shadowtools.enums;

/** Describes the lifecycle of a processing job. */
public enum JobStatus {
    QUEUED,
    PROCESSING,
    COMPLETED,
    FAILED,
    EXPIRED
}
