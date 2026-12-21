package com.shadowtools.exception;

import static com.shadowtools.exception.ErrorResponses.tagResponse;

import com.shadowtools.shared.dto.ApiResponse;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

@Slf4j
final class DatabaseConstraintErrors {

    private DatabaseConstraintErrors() {}

    static ResponseEntity<ApiResponse<Object>> from(DataIntegrityViolationException ex) {
        String full =
                ((ex.getMessage() != null ? ex.getMessage() : "")
                                + " "
                                + (ex.getRootCause() != null
                                                && ex.getRootCause().getMessage() != null
                                        ? ex.getRootCause().getMessage()
                                        : ""))
                        .toLowerCase();

        String message;
        String errorCode;
        Map<String, Object> detail = new LinkedHashMap<>();

        if (matches(full, "email", "unique.*email", "users_email")) {
            message = "Email address is already registered.";
            errorCode = "EMAIL_ALREADY_EXISTS";
            detail.put("field", "email");
        } else if (matches(full, "phone", "users_phone_number")) {
            message = "Phone number is already registered.";
            errorCode = "PHONE_ALREADY_EXISTS";
            detail.put("field", "phoneNumber");
        } else if (matches(full, "subdomain", "subdomains_subdomain")) {
            message = "Subdomain is already taken. Please choose a different name.";
            errorCode = "CONFLICT";
            detail.put("field", "subdomain");
        } else if (matches(full, "user_identifier", "users_user_identifier")) {
            message = "Username is already taken.";
            errorCode = "CONFLICT";
            detail.put("field", "userIdentifier");
        } else if (matches(full, "foreign key")) {
            message = "Referenced data does not exist.";
            errorCode = "VALIDATION_ERROR";
        } else {
            message = "Data constraint violation. Please check your input.";
            errorCode = "VALIDATION_ERROR";
        }

        log.warn("Data integrity violation [{}]", errorCode);
        tagResponse(message);
        detail.put("errorCode", errorCode);
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ApiResponse.failure(message, detail));
    }

    private static boolean matches(String text, String... patterns) {
        for (String p : patterns) {
            if (text.contains(p)) return true;
        }
        return false;
    }
}
