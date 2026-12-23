package com.shadowtools.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/**
 * Single unified exception for all business-layer errors. Use factory methods instead of
 * constructing directly.
 */
@Getter
public class BusinessException extends RuntimeException {
    private static final long serialVersionUID = 1L;


    private final HttpStatus status;
    private final String errorCode;
    private final transient Object details;

    private BusinessException(String message, HttpStatus status, String errorCode, Object details) {
        super(message);
        this.status = status;
        this.errorCode = errorCode;
        this.details = details;
    }

    // ─── 404 Not Found ──────────────────────────────────────────────────────────

    public static BusinessException notFound(String message) {
        return new BusinessException(message, HttpStatus.NOT_FOUND, "RESOURCE_NOT_FOUND", null);
    }

    public static BusinessException notFound(String message, String errorCode) {
        return new BusinessException(message, HttpStatus.NOT_FOUND, errorCode, null);
    }

    // ─── 400 Bad Request ────────────────────────────────────────────────────────

    public static BusinessException badRequest(String message) {
        return new BusinessException(message, HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", null);
    }

    public static BusinessException badRequest(String message, Object details) {
        return new BusinessException(message, HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", details);
    }

    public static BusinessException badRequest(String message, String errorCode, Object details) {
        return new BusinessException(message, HttpStatus.BAD_REQUEST, errorCode, details);
    }

    // ─── 409 Conflict ───────────────────────────────────────────────────────────

    public static BusinessException conflict(String message) {
        return new BusinessException(message, HttpStatus.CONFLICT, "CONFLICT", null);
    }

    public static BusinessException conflict(String message, String errorCode) {
        return new BusinessException(message, HttpStatus.CONFLICT, errorCode, null);
    }

    // ─── 403 Forbidden ──────────────────────────────────────────────────────────

    public static BusinessException forbidden(String message) {
        return new BusinessException(message, HttpStatus.FORBIDDEN, "FORBIDDEN", null);
    }

    public static BusinessException forbidden(String message, String errorCode) {
        return new BusinessException(message, HttpStatus.FORBIDDEN, errorCode, null);
    }

    // ─── 401 Unauthorized ───────────────────────────────────────────────────────

    public static BusinessException unauthorized(String message) {
        return new BusinessException(message, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", null);
    }

    public static BusinessException unauthorized(String message, String errorCode) {
        return new BusinessException(message, HttpStatus.UNAUTHORIZED, errorCode, null);
    }

    // ─── 422 Unprocessable ──────────────────────────────────────────────────────

    public static BusinessException unprocessable(String message) {
        return new BusinessException(
                message, HttpStatus.UNPROCESSABLE_ENTITY, "UNPROCESSABLE", null);
    }

    // ─── 410 / 415 / 429 / 500 ──────────────────────────────────────────────────

    public static BusinessException gone(String message, String errorCode) {
        return new BusinessException(message, HttpStatus.GONE, errorCode, null);
    }

    public static BusinessException unsupportedMediaType(String message, String errorCode) {
        return new BusinessException(message, HttpStatus.UNSUPPORTED_MEDIA_TYPE, errorCode, null);
    }

    public static BusinessException tooManyRequests(String message, String errorCode) {
        return new BusinessException(message, HttpStatus.TOO_MANY_REQUESTS, errorCode, null);
    }

    public static BusinessException tooManyRequests(
            String message, String errorCode, Object details) {
        return new BusinessException(message, HttpStatus.TOO_MANY_REQUESTS, errorCode, details);
    }

    /** Creates a server error with a deliberately public message and code. */
    public static BusinessException internal(String message, String errorCode) {
        return new BusinessException(message, HttpStatus.INTERNAL_SERVER_ERROR, errorCode, null);
    }

    // ─── 413 / 502 / 503 ────────────────────────────────────────────────────────

    public static BusinessException payloadTooLarge(String message, String errorCode) {
        return new BusinessException(message, HttpStatus.PAYLOAD_TOO_LARGE, errorCode, null);
    }

    /** An upstream service answered with something we cannot use. */
    public static BusinessException badGateway(String message, String errorCode) {
        return new BusinessException(message, HttpStatus.BAD_GATEWAY, errorCode, null);
    }

    /** An upstream service is unreachable or timed out. */
    public static BusinessException serviceUnavailable(String message, String errorCode) {
        return new BusinessException(message, HttpStatus.SERVICE_UNAVAILABLE, errorCode, null);
    }

    // ─── Generic factory ────────────────────────────────────────────────────────

    /** Creates a domain error from deliberately public response fields. */
    public static BusinessException of(String message, HttpStatus status, String errorCode) {
        return new BusinessException(message, status, errorCode, null);
    }

    /** Creates a domain error from deliberately public response fields. */
    public static BusinessException of(
            String message, HttpStatus status, String errorCode, Object details) {
        return new BusinessException(message, status, errorCode, details);
    }
}
