package com.shadowtools.features.middleware.files.component;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.middleware.files.constants.MediaHttp;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

/** HTTP client for Resource Storage with bounded timeouts; failures map to 4xx/502/503. */
@Component
@Slf4j
public class ResourceStorageClient implements MediaStorageClient {

    private final RestClient http;

    @Autowired
    public ResourceStorageClient(AppProperties properties) {
        this(properties.getMedia(), boundedBuilder(properties.getMedia()));
    }

    /** Visible for tests: lets a mock server be bound to the builder before it is built. */
    ResourceStorageClient(AppProperties.Media media, RestClient.Builder builder) {
        this.http =
                builder.baseUrl(media.getMiddlewareUrl())
                        .defaultHeader(MediaHttp.PROJECT_KEY, media.getKey())
                        .build();
    }

    private static RestClient.Builder boundedBuilder(AppProperties.Media media) {
        JdkClientHttpRequestFactory factory =
                new JdkClientHttpRequestFactory(
                        HttpClient.newBuilder()
                                .connectTimeout(Duration.ofMillis(media.getConnectTimeoutMs()))
                                .build());
        factory.setReadTimeout(Duration.ofMillis(media.getReadTimeoutMs()));
        return RestClient.builder().requestFactory(factory);
    }

    @Override
    public String upload(String filename, String contentType, byte[] content, String variants) {
        String url =
                post(MediaHttp.UPLOAD, filename, contentType, content, variants)
                        .path("data")
                        .path("url")
                        .asText("");
        if (url.isBlank()) throw badGateway();
        return url;
    }

    @Override
    public Map<String, String> uploadMulti(String filename, String contentType, byte[] content) {
        JsonNode urls =
                post(MediaHttp.UPLOAD_MULTI, filename, contentType, content, null)
                        .path("data")
                        .path("urls");
        Map<String, String> result = new LinkedHashMap<>();
        for (String size :
                new String[] {
                    MediaHttp.SIZE_SMALL, MediaHttp.SIZE_MEDIUM, MediaHttp.SIZE_ORIGINAL
                }) {
            String link = urls.path(size).asText("");
            if (link.isBlank()) throw badGateway();
            result.put(size, link);
        }
        return result;
    }

    private JsonNode post(
            String path, String filename, String contentType, byte[] content, String variants) {
        MultipartBodyBuilder body = new MultipartBodyBuilder();
        if (variants != null) body.part(MediaHttp.VARIANTS_PART, variants);
        body.part(MediaHttp.FILE_PART, namedResource(filename, content))
                .contentType(MediaType.parseMediaType(contentType));
        return call(
                () ->
                        http.post()
                                .uri(path)
                                .contentType(MediaType.MULTIPART_FORM_DATA)
                                .body(body.build())
                                .retrieve()
                                .body(JsonNode.class));
    }

    @Override
    public void delete(UUID id) {
        try {
            http.delete().uri(MediaHttp.DELETE, id).retrieve().toBodilessEntity();
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) return;
            throw translate(e);
        } catch (RestClientException e) {
            throw translate(e);
        }
    }

    private static JsonNode call(Supplier<JsonNode> request) {
        try {
            JsonNode response = request.get();
            if (response == null || !response.path("success").asBoolean(false)) throw badGateway();
            return response;
        } catch (RestClientException e) {
            throw translate(e);
        }
    }

    private static ByteArrayResource namedResource(String filename, byte[] content) {
        return new ByteArrayResource(content) {
            @Override
            public String getFilename() {
                return filename;
            }
        };
    }

    /** Never forwards the storage's own message: it may reveal internals. */
    private static BusinessException translate(RestClientException error) {
        if (error instanceof RestClientResponseException response) {
            HttpStatusCode status = response.getStatusCode();
            log.warn("Resource Storage answered {}", status.value());
            return switch (status.value()) {
                case 413 ->
                        BusinessException.payloadTooLarge("Image is too large", "FILE_TOO_LARGE");
                case 400, 415, 422 ->
                        BusinessException.badRequest(
                                "The image was rejected", "FILE_NOT_IMAGE", null);
                default -> badGateway();
            };
        }
        log.warn("Resource Storage unreachable: {}", error.getClass().getSimpleName());
        return BusinessException.serviceUnavailable(
                "Image storage is temporarily unavailable", "MEDIA_STORAGE_UNAVAILABLE");
    }

    private static BusinessException badGateway() {
        return BusinessException.badGateway(
                "Image storage returned an invalid response", "MEDIA_STORAGE_ERROR");
    }
}
