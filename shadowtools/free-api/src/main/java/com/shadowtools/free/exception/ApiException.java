package com.shadowtools.free.exception;

import lombok.Getter;

/** A failure that becomes the error envelope; may name the request field that caused it. */
@Getter
public class ApiException extends RuntimeException {
    private static final long serialVersionUID = 1L;

    private final int status;
    private final String field;
    private final String detail;

    public ApiException(int status, String code) {
        this(status, code, null, null);
    }

    public ApiException(int status, String code, String field, String detail) {
        super(code);
        this.status = status;
        this.field = field;
        this.detail = detail;
    }

    public static void require(boolean valid, int status, String code) {
        if (!valid) throw new ApiException(status, code);
    }

    /** Like {@link #require(boolean, int, String)} but reports which field is wrong and why. */
    public static void require(boolean valid, int status, String code, String field, String detail) {
        if (!valid) throw new ApiException(status, code, field, detail);
    }
}
