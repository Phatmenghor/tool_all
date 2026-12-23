package com.resourcestorage.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

public final class ApiException extends ResponseStatusException {
    private static final long serialVersionUID = 1L;

    private final HttpErrorCode code;
    private final transient Map<String, String> fields;

    public ApiException(
            HttpStatus status, HttpErrorCode code, String message, Map<String, String> fields) {
        this(status, code, message, fields, null);
    }

    public ApiException(HttpStatus status, HttpErrorCode code, Throwable cause) {
        this(status, code, null, Map.of(), cause);
    }

    private ApiException(
            HttpStatus status,
            HttpErrorCode code,
            String message,
            Map<String, String> fields,
            Throwable cause) {
        super(status, message, cause);
        this.code = code;
        this.fields = Map.copyOf(fields);
    }

    public static ApiException badRequest(String message) {
        return new ApiException(
                HttpStatus.BAD_REQUEST, HttpErrorCode.BAD_REQUEST, message, Map.of());
    }

    public static ApiException forbidden(String message) {
        return new ApiException(HttpStatus.FORBIDDEN, HttpErrorCode.FORBIDDEN, message, Map.of());
    }

    public static ApiException notFound(String message) {
        return new ApiException(HttpStatus.NOT_FOUND, HttpErrorCode.NOT_FOUND, message, Map.of());
    }

    public static ApiException conflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, HttpErrorCode.CONFLICT, message, Map.of());
    }

    public static ApiException payloadTooLarge(String message) {
        return new ApiException(
                HttpStatus.PAYLOAD_TOO_LARGE, HttpErrorCode.UPLOAD_TOO_LARGE, message, Map.of());
    }

    public static ApiException unsupportedMediaType(String message) {
        return new ApiException(
                HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                HttpErrorCode.UNSUPPORTED_MEDIA_TYPE,
                message,
                Map.of());
    }

    public static ApiException tooManyRequests(String message) {
        return new ApiException(
                HttpStatus.TOO_MANY_REQUESTS, HttpErrorCode.RATE_LIMITED, message, Map.of());
    }

    /** The upload is well formed, but the image bytes cannot be decoded. */
    public static ApiException unprocessable(String message, Throwable cause) {
        return new ApiException(
                HttpStatus.UNPROCESSABLE_ENTITY,
                HttpErrorCode.VALIDATION_FAILED,
                message,
                Map.of(),
                cause);
    }

    /** An image storage failure reported as HTTP 503. */
    public static ApiException storageUnavailable(Throwable cause) {
        return new ApiException(
                HttpStatus.SERVICE_UNAVAILABLE,
                HttpErrorCode.SERVICE_UNAVAILABLE,
                "Image storage unavailable",
                Map.of(),
                cause);
    }

    public HttpErrorCode code() {
        return code;
    }

    public Map<String, String> fields() {
        return fields;
    }
}
