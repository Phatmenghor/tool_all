package com.shadowtools.enums;

/** Review state of a tool feedback message. */
public enum FeedbackStatus {
    /** New, not reviewed yet. */
    PENDING,
    /** Accepted: worth doing / will be published. */
    APPROVED,
    /** Not acted on (spam, out of scope, duplicate). */
    REJECTED,
    /** The suggestion or fix has been done. */
    DONE
}
