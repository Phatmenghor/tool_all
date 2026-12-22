package com.shadowtools.free.exception;

import java.time.DateTimeException;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.validation.BindException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Turns every failure into the {success,code,errorCode,message} envelope; never leaks a stack
 * trace.
 */
@RestControllerAdvice
public class ApiExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    ResponseEntity<?> error(ApiException e) {
        if (e.getField() == null) return body(e.getStatus(), e.getMessage());
        return ResponseEntity.status(e.getStatus())
                .body(
                        Map.of(
                                "success",
                                false,
                                "code",
                                e.getStatus(),
                                "errorCode",
                                e.getMessage(),
                                "message",
                                "Validation failed",
                                "errors",
                                List.of(Map.of("field", e.getField(), "message", e.getDetail()))));
    }

    /** Bean Validation failures on request bodies and filters: one entry per wrong field. */
    @ExceptionHandler({MethodArgumentNotValidException.class, BindException.class})
    ResponseEntity<?> validation(BindException e) {
        List<Map<String, String>> errors = e.getFieldErrors().stream()
                .map(f -> Map.of("field", f.getField(), "message", String.valueOf(f.getDefaultMessage())))
                .toList();

        return ResponseEntity.status(400)
                .body(Map.of("success", false, "code", 400, "errorCode", "VALIDATION_FAILED", "message", "Validation failed", "errors", errors));
    }

    @ExceptionHandler({
        IllegalArgumentException.class,
        MethodArgumentTypeMismatchException.class,
        HttpMessageNotReadableException.class,
        MissingServletRequestParameterException.class,
        MissingServletRequestPartException.class,
        DateTimeException.class
    })
    ResponseEntity<?> invalid() {
        return body(400, "INVALID_INPUT");
    }

    @ExceptionHandler(NoResourceFoundException.class)
    ResponseEntity<?> notFound() {
        return body(404, "NOT_FOUND");
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<?> methodNotAllowed() {
        return body(405, "METHOD_NOT_ALLOWED");
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    ResponseEntity<?> unsupportedMediaType() {
        return body(415, "UNSUPPORTED_MEDIA_TYPE");
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<?> tooLarge() {
        return body(413, "FILE_TOO_LARGE");
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<?> unexpected(Exception e) {
        log.error("Unhandled error", e);
        return body(500, "INTERNAL_ERROR");
    }

    private static ResponseEntity<?> body(int status, String code) {
        return ResponseEntity.status(status)
                .body(
                        Map.of(
                                "success",
                                false,
                                "code",
                                status,
                                "errorCode",
                                code,
                                "message",
                                ErrorMessages.of(code)));
    }
}
