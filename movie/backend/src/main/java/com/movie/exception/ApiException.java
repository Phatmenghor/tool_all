package com.movie.exception;

import com.movie.shared.constant.HttpErrorCode;

import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

/**
 * An expected failure with a stable machine-readable code. Use the factories ({@link #badRequest},
 * {@link #notFound}, ...) instead of {@code ResponseStatusException} so every error reaches the
 * client as the standard envelope.
 */
public final class ApiException extends ResponseStatusException {
    private org.springframework.http.HttpHeaders headers =
            org.springframework.http.HttpHeaders.EMPTY;
    private final String code;
    private final Map<String, String> fields;

    /** Full constructor: status, code, client message and per-field messages. */
    public ApiException(
            HttpStatusCode status, String code, String message, Map<String, String> fields) {
        this(status, code, message, fields, null);
    }

    /** Failure whose message is the standard text of {@code code}; the cause is only logged. */
    public ApiException(HttpStatusCode status, HttpErrorCode code, Throwable cause) {
        this(status, code.name(), null, Map.of(), cause);
    }

    private ApiException(
            HttpStatusCode status,
            String code,
            String message,
            Map<String, String> fields,
            Throwable cause) {
        super(status, message, cause);
        this.code = code;
        this.fields = Map.copyOf(fields);
    }

    /** 400 with the generic validation code. */
    public static ApiException badRequest(String message) {
        return badRequest(HttpErrorCode.VALIDATION_FAILED.name(), message);
    }

    /** 400 with a specific code. */
    public static ApiException badRequest(String code, String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, code, message, Map.of());
    }

    /** 404 with the generic code. */
    public static ApiException notFound(String message) {
        return notFound(HttpErrorCode.NOT_FOUND.name(), message);
    }

    /** 404 with a specific code. */
    public static ApiException notFound(String code, String message) {
        return new ApiException(HttpStatus.NOT_FOUND, code, message, Map.of());
    }

    /** 403 with the generic access-denied code. */
    public static ApiException forbidden(String message) {
        return forbidden(HttpErrorCode.ACCESS_DENIED.name(), message);
    }

    /** 403 with a specific code. */
    public static ApiException forbidden(String code, String message) {
        return new ApiException(HttpStatus.FORBIDDEN, code, message, Map.of());
    }

    /** 409 with the generic conflict code. */
    public static ApiException conflict(String message) {
        return new ApiException(
                HttpStatus.CONFLICT, HttpErrorCode.CONFLICT.name(), message, Map.of());
    }

    /** 429 with the Redis window's remaining seconds. */
    public static ApiException rateLimited(long retryAfterSeconds) {
        var failure =
                new ApiException(HttpStatus.TOO_MANY_REQUESTS, HttpErrorCode.RATE_LIMITED, null);
        var headers = new org.springframework.http.HttpHeaders();
        headers.set(
                org.springframework.http.HttpHeaders.RETRY_AFTER, Long.toString(retryAfterSeconds));
        failure.headers = org.springframework.http.HttpHeaders.readOnlyHttpHeaders(headers);
        return failure;
    }

    @Override
    public org.springframework.http.HttpHeaders getHeaders() {
        return headers;
    }

    /** 502 for an upstream provider that refused or broke; the cause is only logged. */
    public static ApiException badGateway(String message, Throwable cause) {
        return new ApiException(
                HttpStatus.BAD_GATEWAY,
                HttpErrorCode.SERVICE_UNAVAILABLE.name(),
                message,
                Map.of(),
                cause);
    }

    /** 503 for an unreachable dependency; the cause is only logged. */
    public static ApiException unavailable(Throwable cause) {
        return new ApiException(
                HttpStatus.SERVICE_UNAVAILABLE, HttpErrorCode.SERVICE_UNAVAILABLE, cause);
    }

    /** Machine-readable error code returned to the client. */
    public String code() {
        return code;
    }

    /** Per-field messages, empty when the failure is not tied to input fields. */
    public Map<String, String> fields() {
        return fields;
    }
}
