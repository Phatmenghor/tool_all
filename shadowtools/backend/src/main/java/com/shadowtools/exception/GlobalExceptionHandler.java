package com.shadowtools.exception;

import static com.shadowtools.exception.ErrorResponses.tagResponse;

import com.shadowtools.shared.dto.ApiResponse;
import jakarta.persistence.OptimisticLockException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import org.apache.catalina.connector.ClientAbortException;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.IncorrectResultSizeDataAccessException;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CancellationException;
import java.util.stream.Collectors;

/** Maps MVC exceptions to the public API error envelope. */
@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    private static final HttpStatusCode CLIENT_CLOSED_REQUEST = HttpStatusCode.valueOf(499);
    private static final long BYTES_PER_MIB = 1024L * 1024;
    private static final long MAX_FILE_SIZE_MB = 5;
    private static final long MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * BYTES_PER_MIB;
    private static final String UNEXPECTED_MESSAGE =
            "Something went wrong on our side. Please try again in a moment.";

    /** Renders the domain error's public message, code and optional details. */
    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ApiResponse<Object>> handleBusinessException(
            BusinessException ex, HttpServletRequest request) {
        log.warn("[{}] {} — {}", ex.getErrorCode(), request.getRequestURI(), ex.getMessage());
        tagResponse(ex.getMessage());

        Object responseData =
                ex.getDetails() != null
                        ? Map.of("errorCode", ex.getErrorCode(), "details", ex.getDetails())
                        : Map.of("errorCode", ex.getErrorCode());

        return ResponseEntity.status(ex.getStatus())
                .body(ApiResponse.failure(ex.getMessage(), responseData));
    }

    /** Returns the public response for invalid credentials. */
    @ExceptionHandler(BadCredentialsException.class)
    public ResponseEntity<ApiResponse<Object>> handleBadCredentials(
            BadCredentialsException ex, HttpServletRequest request) {
        log.warn("Auth failed from ip={}", clientIp(request));
        return taggedFailure(
                HttpStatus.UNAUTHORIZED,
                "The email or password is incorrect.",
                "INVALID_CREDENTIALS");
    }

    /** Returns a generic sign-in failure. */
    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ApiResponse<Object>> handleAuthentication(
            AuthenticationException ex, HttpServletRequest request) {
        log.warn("Authentication failed: {} from ip={}", ex.getMessage(), clientIp(request));
        return taggedFailure(
                HttpStatus.UNAUTHORIZED,
                "We couldn't sign you in. Please check your email and password.",
                "INVALID_CREDENTIALS");
    }

    /** Returns the public permission error without security diagnostics. */
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiResponse<Object>> handleAccessDenied(
            AccessDeniedException ex, HttpServletRequest request) {
        log.warn("Access denied: {} — {}", request.getRequestURI(), ex.getMessage());
        return taggedFailure(
                HttpStatus.FORBIDDEN,
                "You don't have permission to do that.",
                "INSUFFICIENT_PERMISSIONS");
    }

    /** Returns the public message for a disabled account. */
    @ExceptionHandler(DisabledException.class)
    public ResponseEntity<ApiResponse<Object>> handleDisabled(
            DisabledException ex, HttpServletRequest request) {
        log.warn("Disabled account login attempt: {}", ex.getMessage());
        return taggedFailure(
                HttpStatus.FORBIDDEN,
                "Your account has been disabled. Please contact support.",
                "ACCOUNT_DISABLED");
    }

    /** Returns the public message for a locked account. */
    @ExceptionHandler(LockedException.class)
    public ResponseEntity<ApiResponse<Object>> handleLocked(
            LockedException ex, HttpServletRequest request) {
        log.warn("Locked account login attempt: {}", ex.getMessage());
        return taggedFailure(
                HttpStatus.FORBIDDEN,
                "Your account has been locked. Please contact support.",
                "ACCOUNT_LOCKED");
    }

    /** Renders validation fields while withholding submitted values. */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResponse<Object>> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpServletRequest request) {

        return ValidationErrors.fromBinding(ex.getBindingResult(), request);
    }

    /** Renders validation failures from method and parameter constraints. */
    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiResponse<Object>> handleConstraintViolation(
            ConstraintViolationException ex, HttpServletRequest request) {
        return ValidationErrors.fromConstraints(ex, request);
    }

    /** Uses one 404 envelope for missing routes and static resources. */
    @ExceptionHandler({
        NoHandlerFoundException.class,
        NoResourceFoundException.class
    })
    public ResponseEntity<ApiResponse<Object>> handleNoHandler(
            Exception ex, HttpServletRequest request) {
        log.warn("Resource/endpoint not found for URI: {}", request.getRequestURI());
        tagResponse("Resource not found");
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(
                        ApiResponse.failure(
                                "We couldn't find what you were looking for.",
                                Map.of("errorCode", "NOT_FOUND", "method", request.getMethod())));
    }

    /** Reports which HTTP methods the endpoint supports. */
    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiResponse<Object>> handleMethodNotSupported(
            HttpRequestMethodNotSupportedException ex) {
        List<String> supported =
                ex.getSupportedHttpMethods() != null
                        ? ex.getSupportedHttpMethods().stream()
                                .map(HttpMethod::name)
                                .collect(Collectors.toList())
                        : List.of();
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
                .body(
                        ApiResponse.failure(
                                "That action isn't available here.",
                                Map.of(
                                        "errorCode",
                                        "METHOD_NOT_SUPPORTED",
                                        "supportedMethods",
                                        supported)));
    }

    /** Returns a generic response for malformed request bodies. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiResponse<Object>> handleNotReadable(
            HttpMessageNotReadableException ex) {
        log.warn("Invalid request body");
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(
                        ApiResponse.failure(
                                "We couldn't read that request. Please try again.",
                                Map.of("errorCode", "INVALID_REQUEST_BODY")));
    }

    /** Returns the upload error with the public per-file size limit. */
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiResponse<Object>> handleUploadTooLarge(
            MaxUploadSizeExceededException ex) {
        log.warn("Upload rejected — file exceeds per-file cap of {}MB", MAX_FILE_SIZE_MB);
        String message =
                String.format(
                        "Your file is too big. Each file can be at most %dMB.", MAX_FILE_SIZE_MB);
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                .body(
                        ApiResponse.failure(
                                message,
                                Map.of(
                                        "errorCode", "FILE_TOO_LARGE",
                                        "maxFileSizeBytes", MAX_FILE_SIZE_BYTES,
                                        "maxFileSizeMb", MAX_FILE_SIZE_MB)));
    }

    /** Identifies the required request parameter by name. */
    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ApiResponse<Object>> handleMissingParameter(
            MissingServletRequestParameterException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(
                        ApiResponse.failure(
                                "Some required information is missing.",
                                Map.of(
                                        "errorCode",
                                        "MISSING_PARAMETER",
                                        "field",
                                        ex.getParameterName())));
    }

    // A request sent with the wrong body type (e.g. a plain form to the multipart job endpoint) is
    // a client error, not a 500.
    /** Reports which media types the endpoint accepts. */
    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ApiResponse<Object>> handleMediaTypeNotSupported(
            HttpMediaTypeNotSupportedException ex) {
        List<String> supported =
                ex.getSupportedMediaTypes().stream()
                        .map(Object::toString)
                        .collect(Collectors.toList());
        return ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE)
                .body(
                        ApiResponse.failure(
                                "This request must be sent as "
                                        + (supported.isEmpty()
                                                ? "a supported content type"
                                                : String.join(" or ", supported))
                                        + ".",
                                Map.of(
                                        "errorCode",
                                        "UNSUPPORTED_MEDIA_TYPE",
                                        "supportedMediaTypes",
                                        supported)));
    }

    // A multipart request that is malformed or misses a required part.
    /** Maps malformed multipart requests and preserves upload limit errors. */
    @ExceptionHandler({
        MissingServletRequestPartException.class,
        MultipartException.class
    })
    public ResponseEntity<ApiResponse<Object>> handleBadMultipart(Exception ex) {
        if (ex instanceof MaxUploadSizeExceededException tooLarge) {
            return handleUploadTooLarge(tooLarge);
        }
        log.warn("Invalid multipart request");
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(
                        ApiResponse.failure(
                                "The upload could not be read. Please choose the files again.",
                                Map.of("errorCode", "INVALID_MULTIPART")));
    }

    /** Identifies a parameter that could not be converted. */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ApiResponse<Object>> handleTypeMismatch(
            MethodArgumentTypeMismatchException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(
                        ApiResponse.failure(
                                "That link or value doesn't look right.",
                                Map.of("errorCode", "TYPE_MISMATCH", "field", ex.getName())));
    }

    /** Reports a concurrent update conflict. */
    @ExceptionHandler({
        OptimisticLockException.class,
        ObjectOptimisticLockingFailureException.class
    })
    public ResponseEntity<ApiResponse<Object>> handleOptimisticLock(
            Exception ex, HttpServletRequest request) {
        log.warn("Optimistic lock conflict for {}: {}", request.getRequestURI(), ex.getMessage());
        return taggedFailure(
                HttpStatus.CONFLICT,
                "Someone else just changed this. Please refresh and try again.",
                "CONFLICT");
    }

    /** Maps database constraints to stable public error codes. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiResponse<Object>> handleDataIntegrity(
            DataIntegrityViolationException ex, HttpServletRequest request) {
        return DatabaseConstraintErrors.from(ex);
    }

    /** Returns a generic persistence failure. */
    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<ApiResponse<Object>> handleDataAccess(
            DataAccessException ex, HttpServletRequest request) {
        log.error("DB access error for {}: {}", request.getRequestURI(), ex.getMessage(), ex);
        return taggedFailure(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "We couldn't save your changes. Please try again.",
                "DATABASE_ERROR");
    }

    /** Returns a generic database failure and logs the SQL state. */
    @ExceptionHandler(SQLException.class)
    public ResponseEntity<ApiResponse<Object>> handleSQL(
            SQLException ex, HttpServletRequest request) {
        log.error(
                "SQL error for {} [state={}]: {}",
                request.getRequestURI(),
                ex.getSQLState(),
                ex.getMessage(),
                ex);
        return taggedFailure(
                HttpStatus.INTERNAL_SERVER_ERROR, UNEXPECTED_MESSAGE, "DATABASE_ERROR");
    }

    /** Returns a generic error for an unexpected query result count. */
    @ExceptionHandler(IncorrectResultSizeDataAccessException.class)
    public ResponseEntity<ApiResponse<Object>> handleIncorrectResultSize(
            IncorrectResultSizeDataAccessException ex,
            HttpServletRequest request) {
        log.error(
                "Data integrity issue — multiple results for single query: {}",
                ex.getMessage(),
                ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(
                        ApiResponse.failure(
                                "We couldn't complete that because it conflicts with existing"
                                        + " data.",
                                Map.of("errorCode", "INTERNAL_SERVER_ERROR")));
    }

    /** Returns the application's cancellation status and envelope. */
    @ExceptionHandler(CancellationException.class)
    public ResponseEntity<ApiResponse<Object>> handleCancellation(
            CancellationException ex, HttpServletRequest request) {
        log.warn("Request cancelled on {} — {}", request.getRequestURI(), ex.getMessage());
        return taggedFailure(
                CLIENT_CLOSED_REQUEST, "The request was cancelled.", "REQUEST_CANCELLED");
    }

    /** Records a disconnected client without attempting to write a body. */
    @ExceptionHandler(ClientAbortException.class)
    public void handleClientAbort(ClientAbortException ex, HttpServletRequest request) {
        log.warn("Client connection aborted on {} — {}", request.getRequestURI(), ex.getMessage());
        tagResponse("Client connection aborted");
    }

    /** Logs diagnostics and returns a generic error with a support trace ID. */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<Object>> handleGeneric(
            Exception ex, HttpServletRequest request) {
        String traceId = UUID.randomUUID().toString();
        log.error(
                "Unhandled exception [traceId={}] for {}: {}",
                traceId,
                request.getRequestURI(),
                ex.getMessage(),
                ex);
        tagResponse("An unexpected error occurred. [" + traceId + "]");
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(
                        ApiResponse.failure(
                                UNEXPECTED_MESSAGE,
                                Map.of("errorCode", "INTERNAL_SERVER_ERROR", "traceId", traceId)));
    }

    private static ResponseEntity<ApiResponse<Object>> taggedFailure(
            HttpStatusCode status, String message, String code) {
        tagResponse(message);
        return ResponseEntity.status(status)
                .body(ApiResponse.failure(message, Map.of("errorCode", code)));
    }

    private String clientIp(HttpServletRequest request) {
        String xff = request.getHeader("X-Forwarded-For");
        return xff != null ? xff.split(",")[0].trim() : request.getRemoteAddr();
    }
}
