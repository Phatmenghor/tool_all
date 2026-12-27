package com.shadowtools.exception;

import lombok.Data;
import lombok.NoArgsConstructor;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

class GlobalExceptionHandlerTest {

    private static final String INTERNAL = "private-diagnostic-marker";

    private final MockMvc mvc =
            MockMvcBuilders.standaloneSetup(new ErrorController())
                    .setControllerAdvice(new GlobalExceptionHandler())
                    .build();

    @AfterEach
    void clearLoggingContext() {
        MDC.clear();
    }

    @Test
    void unexpectedExceptionUsesSupportId() throws Exception {
        assertEnvelope(mvc.perform(get("/errors/runtime")), 500, "INTERNAL_SERVER_ERROR")
                .andExpect(jsonPath("$.data.traceId").isString());
    }

    @Test
    void dataIntegrityViolationHidesDatabaseMessage() throws Exception {
        assertEnvelope(mvc.perform(get("/errors/integrity")), 400, "EMAIL_ALREADY_EXISTS")
                .andExpect(jsonPath("$.data.field").value("email"));
    }

    @Test
    void databaseUniqueViolationUsesSqlStateAndConstraintName() throws Exception {
        assertEnvelope(mvc.perform(get("/errors/unique")), 409, "CONFLICT")
                .andExpect(jsonPath("$.data.field").value("slug"));
        assertEnvelope(mvc.perform(get("/errors/foreign-key")), 400, "VALIDATION_ERROR");
    }

    @Test
    void invalidFieldDoesNotEchoSubmittedValue() throws Exception {
        assertEnvelope(
                        mvc.perform(
                                post("/errors/body")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"password\":\"" + INTERNAL + "\"}")),
                        400,
                        "VALIDATION_ERROR")
                .andExpect(
                        jsonPath("$.data.fieldErrors.password.message")
                                .value("size must be between 0 and 8"))
                .andExpect(jsonPath("$.data.fieldErrors.password.rejectedValue").value("null"))
                .andExpect(jsonPath("$.data.invalidFields[0]").value("password"));
    }

    @Test
    void malformedJsonHidesParserDetails() throws Exception {
        assertEnvelope(
                mvc.perform(
                        post("/errors/body")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"password\":" + INTERNAL)),
                400,
                "INVALID_REQUEST_BODY");
    }

    @Test
    void missingRouteUsesPublicNotFoundEnvelope() throws Exception {
        assertEnvelope(mvc.perform(get("/" + INTERNAL)), 404, "NOT_FOUND")
                .andExpect(jsonPath("$.data.method").value("GET"));
    }

    @Test
    void unsupportedMethodListsSupportedMethods() throws Exception {
        assertEnvelope(mvc.perform(get("/errors/body")), 405, "METHOD_NOT_SUPPORTED")
                .andExpect(jsonPath("$.data.supportedMethods[0]").value("POST"));
    }

    @Test
    void unsupportedMediaTypeListsSupportedTypes() throws Exception {
        assertEnvelope(
                        mvc.perform(
                                post("/errors/body")
                                        .contentType("application/" + INTERNAL)
                                        .content(INTERNAL)),
                        415,
                        "UNSUPPORTED_MEDIA_TYPE")
                .andExpect(jsonPath("$.data.supportedMediaTypes[0]").value("application/json"));
    }

    @Test
    void accessDeniedHidesSecurityMessage() throws Exception {
        assertEnvelope(mvc.perform(get("/errors/denied")), 403, "INSUFFICIENT_PERMISSIONS");
    }

    private ResultActions assertEnvelope(ResultActions result, int httpStatus, String code)
            throws Exception {
        return result.andExpect(status().is(httpStatus))
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").isString())
                .andExpect(jsonPath("$.data.errorCode").value(code))
                .andExpect(jsonPath("$.trace").doesNotExist())
                .andExpect(jsonPath("$.exception").doesNotExist())
                .andExpect(content().string(not(containsString(INTERNAL))))
                .andExpect(content().string(not(containsString("ErrorController"))));
    }

    @RestController
    static class ErrorController {

        @GetMapping("/errors/runtime")
        void runtime() {
            throw new IllegalStateException(INTERNAL, new IllegalArgumentException(INTERNAL));
        }

        @GetMapping("/errors/integrity")
        void integrity() {
            throw new DataIntegrityViolationException(INTERNAL + " users_email");
        }

        @GetMapping("/errors/unique")
        void unique() {
            var sql = new java.sql.SQLException(INTERNAL, "23505");
            throw new DataIntegrityViolationException(INTERNAL,
                    new org.hibernate.exception.ConstraintViolationException(INTERNAL, sql, "uk_tool_slug"));
        }

        @GetMapping("/errors/foreign-key")
        void foreignKey() {
            throw new DataIntegrityViolationException(INTERNAL,
                    new java.sql.SQLException("foreign key " + INTERNAL, "23503"));
        }

        @GetMapping("/errors/denied")
        void denied() {
            throw new AccessDeniedException(INTERNAL);
        }

        @PostMapping(path = "/errors/body", consumes = MediaType.APPLICATION_JSON_VALUE)
        void body(@RequestBody @Valid Request request) {}
    }

    @Data
    @NoArgsConstructor
    static class Request {
        @Size(max = 8)
        private String password;
    }
}
