package com.movie.exception;

import com.movie.shared.constant.HttpErrorCode;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.dto.ErrorDetails;

import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.RestClient.RequestHeadersSpec.ConvertibleClientHttpResponse;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Set;

/** Maps upstream API responses to Movie's exception contract without exposing upstream messages. */
public final class UpstreamApiResponse {
    private UpstreamApiResponse() {}

    /** Success bodies pass through; storage client errors keep their code, message and fields. */
    public static <T> ApiResponse<T> read(
            ConvertibleClientHttpResponse response, ParameterizedTypeReference<ApiResponse<T>> type)
            throws IOException {
        var status = response.getStatusCode();
        if (status.is3xxRedirection()
                || status.is5xxServerError()
                || status.value() == HttpStatus.UNAUTHORIZED.value()
                || status.value() == HttpStatus.FORBIDDEN.value()) {
            throw unavailable(null);
        }
        if (status.is4xxClientError()) throw clientError(response, status.value());
        var payload = response.bodyTo(type);
        if (payload == null || !payload.isSuccess() || payload.getData() == null) {
            throw unavailable(null);
        }
        return payload;
    }

    private static ApiException clientError(ConvertibleClientHttpResponse response, int status)
            throws IOException {
        var failure =
                response.bodyTo(new ParameterizedTypeReference<ApiResponse<ErrorDetails>>() {});
        if (failure == null || failure.isSuccess() || failure.getData() == null) {
            return unavailable(null);
        }
        var details = failure.getData();
        var httpStatus = HttpStatus.resolve(status);
        if (httpStatus == null
                || !Set.of(
                                HttpStatus.BAD_REQUEST,
                                HttpStatus.NOT_FOUND,
                                HttpStatus.CONFLICT,
                                HttpStatus.PAYLOAD_TOO_LARGE,
                                HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                                HttpStatus.UNPROCESSABLE_ENTITY,
                                HttpStatus.TOO_MANY_REQUESTS)
                        .contains(httpStatus)) {
            return unavailable(null);
        }

        var code = HttpErrorCode.of(httpStatus);
        var supplied = details.getFields();
        if (!code.name().equals(details.getErrorCode())
                || (supplied != null
                        && supplied.entrySet().stream()
                                .anyMatch(
                                        entry ->
                                                entry.getValue() == null
                                                        || !entry.getKey()
                                                                .matches("[A-Za-z0-9_.]+")))) {
            return unavailable(null);
        }

        // Preserve field names while keeping upstream messages and details private.
        var fields = new LinkedHashMap<String, String>();
        if (supplied != null)
            supplied.keySet().forEach(field -> fields.put(field, "Invalid value"));
        return new ApiException(httpStatus, code.name(), code.getMessage(), fields);
    }

    private static ApiException unavailable(Throwable cause) {
        return new ApiException(
                HttpStatus.SERVICE_UNAVAILABLE, HttpErrorCode.SERVICE_UNAVAILABLE, cause);
    }
}
