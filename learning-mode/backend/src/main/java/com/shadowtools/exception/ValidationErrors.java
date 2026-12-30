package com.shadowtools.exception;

import static com.shadowtools.exception.ErrorResponses.tagResponse;

import com.shadowtools.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.BindingResult;
import org.springframework.validation.FieldError;

@Slf4j
final class ValidationErrors {

    private static final String DEFAULT_FIELD_MESSAGE = "Validation failed";
    private static final String VALIDATION_ERROR = "VALIDATION_ERROR";

    private ValidationErrors() {}

    static ResponseEntity<ApiResponse<Object>> fromBinding(
            BindingResult binding, HttpServletRequest request) {
        Map<String, Object> fieldErrors = new LinkedHashMap<>();
        List<String> missingFields = new ArrayList<>();
        List<String> invalidFields = new ArrayList<>();

        // Keep the envelope field while withholding submitted values, including credentials.
        for (var error : binding.getFieldErrors()) {
            String field = error.getField();
            String message = fieldMessage(error);

            fieldErrors.put(field, Map.of("message", message, "rejectedValue", "null"));

            if (message.contains("required")
                    || message.contains("must not be null")
                    || message.contains("must not be blank")) {
                missingFields.add(field);
            } else {
                invalidFields.add(field);
            }
        }

        log.warn(
                "Validation failed for {} — {} field error(s)",
                request.getRequestURI(),
                fieldErrors.size());
        tagResponse(
                String.format(
                        "Validation failed: %s",
                        String.join(
                                ", ", invalidFields.isEmpty() ? missingFields : invalidFields)));

        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(
                        ApiResponse.failure(
                                "Please check the highlighted fields and try again.",
                                Map.of(
                                        "errorCode", VALIDATION_ERROR,
                                        "fieldErrors", fieldErrors,
                                        "missingFields", missingFields,
                                        "invalidFields", invalidFields)));
    }

    static ResponseEntity<ApiResponse<Object>> fromConstraints(
            ConstraintViolationException ex, HttpServletRequest request) {
        Map<String, String> violations =
                ex.getConstraintViolations().stream()
                        .collect(
                                Collectors.toMap(
                                        v -> v.getPropertyPath().toString(),
                                        ValidationErrors::constraintMessage,
                                        (a, b) -> a,
                                        LinkedHashMap::new));

        log.warn("Constraint violation for {}", request.getRequestURI());

        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(
                        ApiResponse.failure(
                                "Some of the information isn't valid. Please check it and try"
                                        + " again.",
                                Map.of("errorCode", VALIDATION_ERROR, "violations", violations)));
    }

    private static String fieldMessage(FieldError error) {
        if (error.isBindingFailure() || !error.contains(ConstraintViolation.class)) {
            return DEFAULT_FIELD_MESSAGE;
        }
        return constraintMessage(error.unwrap(ConstraintViolation.class));
    }

    private static String constraintMessage(ConstraintViolation<?> violation) {
        // Use messages from the configured annotation, never a validator's dynamic diagnostics.
        var descriptor = violation.getConstraintDescriptor();
        if (descriptor == null
                || !descriptor.getMessageTemplate().equals(violation.getMessageTemplate())
                || descriptor.getMessageTemplate().contains("${")) {
            return DEFAULT_FIELD_MESSAGE;
        }
        String message = violation.getMessage();
        return message == null ? DEFAULT_FIELD_MESSAGE : message;
    }
}
