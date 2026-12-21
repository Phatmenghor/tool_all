package com.resourcestorage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.resourcestorage.exception.ApiException;
import com.resourcestorage.exception.HttpErrorCode;
import com.resourcestorage.shared.dto.ApiResponse;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;

import java.io.IOException;
import java.util.Map;

class ApiErrorsTest {

    @Test
    void simpleFactoriesPairEachStatusWithItsCode() {
        assertError(
                ApiException.badRequest("m"), HttpStatus.BAD_REQUEST, HttpErrorCode.BAD_REQUEST);
        assertError(ApiException.forbidden("m"), HttpStatus.FORBIDDEN, HttpErrorCode.FORBIDDEN);
        assertError(ApiException.notFound("m"), HttpStatus.NOT_FOUND, HttpErrorCode.NOT_FOUND);
        assertError(ApiException.conflict("m"), HttpStatus.CONFLICT, HttpErrorCode.CONFLICT);
        assertError(
                ApiException.payloadTooLarge("m"),
                HttpStatus.PAYLOAD_TOO_LARGE,
                HttpErrorCode.UPLOAD_TOO_LARGE);
        assertError(
                ApiException.unsupportedMediaType("m"),
                HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                HttpErrorCode.UNSUPPORTED_MEDIA_TYPE);
        assertError(
                ApiException.tooManyRequests("m"),
                HttpStatus.TOO_MANY_REQUESTS,
                HttpErrorCode.RATE_LIMITED);
    }

    @Test
    void unprocessableKeepsTheCause() {
        var cause = new IOException("bad bytes");

        var error = ApiException.unprocessable("Image could not be decoded", cause);

        assertError(error, HttpStatus.UNPROCESSABLE_ENTITY, HttpErrorCode.VALIDATION_FAILED);
        assertEquals("Image could not be decoded", error.getReason());
        assertSame(cause, error.getCause());
    }

    @Test
    void storageUnavailableIs503WithAGenericMessage() {
        var cause = new IOException("disk /var/data is full");

        var error = ApiException.storageUnavailable(cause);

        assertError(error, HttpStatus.SERVICE_UNAVAILABLE, HttpErrorCode.SERVICE_UNAVAILABLE);
        assertEquals("Image storage unavailable", error.getReason());
        assertSame(cause, error.getCause());
    }

    @Test
    void fieldErrorsAreCopiedSoTheyCannotChangeLater() {
        var fields = new java.util.HashMap<>(Map.of("name", "Required"));
        var error =
                new ApiException(
                        HttpStatus.BAD_REQUEST, HttpErrorCode.VALIDATION_FAILED, "m", fields);

        fields.put("other", "x");

        assertEquals(Map.of("name", "Required"), error.fields());
        assertThrows(UnsupportedOperationException.class, () -> error.fields().put("a", "b"));
    }

    @ParameterizedTest
    @CsvSource({
        "400,VALIDATION_FAILED",
        "422,VALIDATION_FAILED",
        "401,AUTHENTICATION_REQUIRED",
        "403,ACCESS_DENIED",
        "404,NOT_FOUND",
        "405,METHOD_NOT_ALLOWED",
        "409,CONFLICT",
        "413,UPLOAD_TOO_LARGE",
        "415,UNSUPPORTED_MEDIA_TYPE",
        "429,RATE_LIMITED",
        "502,SERVICE_UNAVAILABLE",
        "503,SERVICE_UNAVAILABLE",
        "504,SERVICE_UNAVAILABLE",
        "500,INTERNAL_ERROR",
        "501,INTERNAL_ERROR",
        "402,REQUEST_FAILED"
    })
    void mapsHttpStatusToErrorCode(int status, HttpErrorCode expected) {
        assertEquals(expected, HttpErrorCode.of(HttpStatusCode.valueOf(status)));
    }

    @Test
    void everyErrorCodeHasAMessage() {
        for (var code : HttpErrorCode.values()) {
            assertFalse(code.getMessage().isBlank(), code.name());
        }
    }

    @Test
    void successEnvelope() {
        var response = ApiResponse.success("done", 42);

        assertTrue(response.isSuccess());
        assertEquals("done", response.getMessage());
        assertEquals(42, response.getData());
        assertEquals("+07:00", response.getTimestamp().getOffset().getId());
    }

    @Test
    void failureEnvelope() {
        var response = ApiResponse.failure("nope", "details");

        assertFalse(response.isSuccess());
        assertEquals("nope", response.getMessage());
        assertEquals("details", response.getData());
        assertEquals("+07:00", response.getTimestamp().getOffset().getId());
    }

    @Test
    void envelopeAllowsNoData() {
        assertNull(ApiResponse.success("ok", null).getData());
    }

    private static void assertError(ApiException error, HttpStatus status, HttpErrorCode code) {
        assertEquals(status, error.getStatusCode());
        assertEquals(code, error.code());
        assertTrue(error.fields().isEmpty());
    }
}
