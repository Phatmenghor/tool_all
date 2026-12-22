package com.shadowtools.free.features.middleware.files.component;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.free.config.MediaIntegrationProperties;
import com.shadowtools.free.exception.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/** Stores and removes images in Resource Storage; failures map to 502/503. */
@Component
public class ResourceStorageClient {
    static final String KEY_HEADER = "X-Project-Key";
    static final String UPLOAD_PATH = "/api/v1/media/upload";
    static final String DELETE_PATH = "/api/v1/media/{uuid}";
    private static final Logger log = LoggerFactory.getLogger(ResourceStorageClient.class);

    private final MediaIntegrationProperties props;
    private final RestClient http;

    @Autowired
    public ResourceStorageClient(MediaIntegrationProperties props, RestClient.Builder builder) {
        this(props, client(props, builder));
    }

    ResourceStorageClient(MediaIntegrationProperties props, RestClient http) {
        this.props = props;
        this.http = http;
    }

    private static RestClient client(MediaIntegrationProperties props, RestClient.Builder builder) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(props.getConnectTimeout());
        factory.setReadTimeout(props.getReadTimeout());
        return builder.baseUrl(props.getMiddlewareUrl()).requestFactory(factory).build();
    }

    /**
     * Uploads one image and returns its relative url, e.g. {@code /media/shadowtools/2026-12/uuid}.
     */
    public String upload(byte[] bytes, String filename) {
        requireConfigured();
        var parts = new LinkedMultiValueMap<String, Object>();
        parts.add(
                "file",
                new ByteArrayResource(bytes) {
                    @Override
                    public String getFilename() {
                        return filename;
                    }
                });
        try {
            JsonNode reply =
                    http.post()
                            .uri(UPLOAD_PATH)
                            .header(KEY_HEADER, props.getKey())
                            .body(parts)
                            .retrieve()
                            .body(JsonNode.class);
            String url = reply == null ? "" : reply.path("data").path("url").asText("");
            if (url.isBlank()) throw new ApiException(502, "STORAGE_BAD_RESPONSE");
            return url;
        } catch (RestClientException e) {
            throw failure(e);
        }
    }

    /** Deletes a stored file; a file that is already gone counts as deleted. */
    public void delete(String url) {
        requireConfigured();
        try {
            http.delete()
                    .uri(DELETE_PATH, uuid(url))
                    .header(KEY_HEADER, props.getKey())
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() != 404) throw failure(e);
        } catch (RestClientException e) {
            throw failure(e);
        }
    }

    /** Best-effort delete for cleanup paths that must not fail the caller. */
    public void deleteQuietly(String url) {
        try {
            delete(url);
        } catch (RuntimeException e) {
            log.warn("Could not delete stored file {}: {}", url, e.getMessage());
        }
    }

    /** Full URL a browser can use; {@code size} is sm, md or o. */
    public String publicUrl(String url, String size) {
        return props.getPublicUrl() + url + "?size=" + size;
    }

    private static String uuid(String url) {
        return url.substring(url.lastIndexOf('/') + 1);
    }

    private void requireConfigured() {
        if (!props.configured()) throw new ApiException(503, "STORAGE_NOT_CONFIGURED");
    }

    private static ApiException failure(RestClientException e) {
        if (e instanceof RestClientResponseException r) {
            log.warn("Resource Storage answered {}", r.getStatusCode().value());
            return new ApiException(502, "STORAGE_ERROR");
        }
        log.warn("Resource Storage unreachable: {}", e.getClass().getSimpleName());
        return new ApiException(503, "STORAGE_UNAVAILABLE");
    }
}
