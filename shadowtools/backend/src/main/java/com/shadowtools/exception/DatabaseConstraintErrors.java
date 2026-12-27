package com.shadowtools.exception;

import static com.shadowtools.exception.ErrorResponses.tagResponse;

import com.shadowtools.shared.dto.ApiResponse;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

@Slf4j
final class DatabaseConstraintErrors {

    private DatabaseConstraintErrors() {}

    static ResponseEntity<ApiResponse<Object>> from(DataIntegrityViolationException ex) {
        boolean unique = false;
        String constraint = "";
        for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
            if (cause instanceof ConstraintViolationException violation
                    && violation.getConstraintName() != null) {
                constraint = violation.getConstraintName().toLowerCase(Locale.ROOT);
            }
            if (cause instanceof SQLException sql) {
                for (SQLException error = sql; error != null; error = error.getNextException()) {
                    if ("23505".equals(error.getSQLState())) unique = true;
                }
            }
        }
        String full =
                ((ex.getMessage() != null ? ex.getMessage() : "")
                                + " "
                                + (ex.getRootCause() != null
                                                && ex.getRootCause().getMessage() != null
                                        ? ex.getRootCause().getMessage()
                                        : ""))
                        .toLowerCase(Locale.ROOT);

        String message;
        String errorCode;
        Map<String, Object> detail = new LinkedHashMap<>();

        if (unique) {
            Conflict conflict = uniqueConflict(constraint);
            message = conflict.message();
            errorCode = conflict.code();
            if (conflict.field() != null) detail.put("field", conflict.field());
        } else if (matches(full, "email", "unique.*email", "users_email")) {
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
        return ResponseEntity.status(unique ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST)
                .body(ApiResponse.failure(message, detail));
    }

    private record Conflict(String message, String code, String field) {}

    private static Conflict uniqueConflict(String constraint) {
        if (matches(constraint, "uk_users_email")) {
            return new Conflict("Email address is already registered.", "EMAIL_ALREADY_EXISTS", "email");
        }
        if (matches(constraint, "uk_users_google_sub")) {
            return new Conflict("Google account is already linked.", "CONFLICT", "googleSub");
        }
        if (matches(constraint, "uk_tool_slug", "uk_tool_categories_slug", "uk_category_redirect_old")) {
            return new Conflict("Slug is already taken.", "CONFLICT", "slug");
        }
        if (matches(constraint, "uk_roles_code")) {
            return new Conflict("Role code already exists.", "ROLE_EXISTS", "code");
        }
        if (matches(constraint, "uk_short_links_code", "uk_tool_code", "uk_tool_categories_code")) {
            return new Conflict("Code is already taken.", "CONFLICT", "code");
        }
        if (matches(constraint, "uk_tool_category_link")) {
            return new Conflict("The tool is already linked here.", "ALREADY_LINKED", "nodeId");
        }
        if (matches(constraint, "uk_tool_section_key")) {
            return new Conflict("Section key is already in use.", "CONFLICT", "sectionKey");
        }
        return new Conflict("A record already exists with that value.", "CONFLICT", null);
    }

    private static boolean matches(String text, String... patterns) {
        for (String p : patterns) {
            if (text.contains(p)) return true;
        }
        return false;
    }
}
