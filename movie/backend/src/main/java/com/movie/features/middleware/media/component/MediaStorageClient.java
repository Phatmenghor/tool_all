package com.movie.features.middleware.media.component;

import com.movie.exception.ApiException;
import com.movie.features.middleware.media.config.MediaIntegrationProperties;
import com.movie.features.middleware.media.constant.MediaHttp;
import com.movie.features.middleware.media.dto.request.VariantMode;
import com.movie.features.middleware.media.dto.response.AssetResponse;
import com.movie.features.middleware.media.dto.response.UploadResponse;
import com.movie.shared.constant.HttpErrorCode;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.dto.ErrorDetails;

import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClient.RequestHeadersSpec.ConvertibleClientHttpResponse;
import org.springframework.web.client.RestClientException;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.UUID;

/**
 * HTTP client for Resource Storage: upload one size, upload three sizes, delete. Storage failures
 * are translated to {@link ApiException}; the project key is never exposed to callers.
 */
@Component
public class MediaStorageClient {
    private final RestClient storage;
    private final String key;

    /** Builds the client from the configured Resource Storage URL and project key. */
    @org.springframework.beans.factory.annotation.Autowired
    public MediaStorageClient(MediaIntegrationProperties properties) {
        this(
                RestClient.builder()
                        .baseUrl(properties.getMiddlewareUrl())
                        .requestFactory(requestFactory(properties))
                        .build(),
                properties.getKey());
    }

    /** Uses a prepared client; lets tests swap the transport. */
    public MediaStorageClient(RestClient storage, String key) {
        this.storage = storage;
        this.key = key;
    }

    private static JdkClientHttpRequestFactory requestFactory(
            MediaIntegrationProperties properties) {
        var factory =
                new JdkClientHttpRequestFactory(
                        HttpClient.newBuilder()
                                .connectTimeout(Duration.ofMillis(properties.getConnectTimeoutMs()))
                                .build());
        factory.setReadTimeout(Duration.ofMillis(properties.getReadTimeoutMs()));
        return factory;
    }

    /** Stores one image in the requested size (default: both small and medium). */
    public ApiResponse<UploadResponse> upload(MultipartFile file, VariantMode variants) {
        var body = new MultipartBodyBuilder();
        if (variants != null) body.part(MediaHttp.VARIANTS, variants.name());
        body.part(MediaHttp.FILE, file.getResource());
        return post(MediaHttp.UPLOAD, body, new ParameterizedTypeReference<>() {});
    }

    /** Stores one image in all three sizes: sm, md and o. */
    public ApiResponse<UploadResponse> uploadMulti(MultipartFile file) {
        var body = new MultipartBodyBuilder();
        body.part(MediaHttp.FILE, file.getResource());
        return post(MediaHttp.UPLOAD_MULTI, body, new ParameterizedTypeReference<>() {});
    }

    /** Marks an image deleted in Resource Storage. */
    public ApiResponse<AssetResponse> delete(UUID id) {
        try {
            return storage.delete()
                    .uri(MediaHttp.API_PATH + "/{id}", id)
                    .header(MediaHttp.PROJECT_KEY, key)
                    .accept(MediaType.APPLICATION_JSON)
                    .exchange(
                            (request, response) ->
                                    read(response, new ParameterizedTypeReference<>() {}));
        } catch (RestClientException error) {
            throw unavailable(error);
        }
    }

    private <T> ApiResponse<T> post(
            String path,
            MultipartBodyBuilder body,
            ParameterizedTypeReference<ApiResponse<T>> type) {
        try {
            return storage.post()
                    .uri(MediaHttp.API_PATH + path)
                    .header(MediaHttp.PROJECT_KEY, key)
                    .accept(MediaType.APPLICATION_JSON)
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(body.build())
                    .exchange((request, response) -> read(response, type));
        } catch (RestClientException error) {
            throw unavailable(error);
        }
    }

    /** Success bodies pass through; storage client errors keep their code, message and fields. */
    private static <T> ApiResponse<T> read(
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
                || !java.util.Set.of(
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
        var fields = new java.util.LinkedHashMap<String, String>();
        if (supplied != null)
            supplied.keySet().forEach(field -> fields.put(field, "Invalid value"));
        return new ApiException(httpStatus, code.name(), code.getMessage(), fields);
    }

    private static ApiException unavailable(Throwable cause) {
        return new ApiException(
                HttpStatus.SERVICE_UNAVAILABLE, HttpErrorCode.SERVICE_UNAVAILABLE, cause);
    }
}
