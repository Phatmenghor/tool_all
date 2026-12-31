package com.movie.features.middleware.files.component;

import com.movie.config.FileStorageProperties;
import com.movie.exception.UpstreamApiResponse;
import com.movie.features.middleware.files.constant.FileHttp;
import com.movie.features.middleware.files.dto.response.AssetResponse;
import com.movie.features.middleware.files.dto.response.UploadResponse;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.constant.ApiPaths;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.multipart.MultipartFile;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.UUID;

/**
 * HTTP client for Resource Storage: upload one size, upload three sizes, delete. Storage failures
 * use the shared error mapping; the project key stays inside the client.
 */
@Component
public class FileStorageClient {
    private final RestClient storage;
    private final String key;

    /** Builds the client from the configured Resource Storage URL and project key. */
    @Autowired
    public FileStorageClient(FileStorageProperties properties) {
        this(
                RestClient.builder()
                        .baseUrl(properties.getMiddlewareUrl())
                        .requestFactory(requestFactory(properties))
                        .build(),
                properties.getKey());
    }

    /** Uses a prepared client; lets tests swap the transport. */
    public FileStorageClient(RestClient storage, String key) {
        this.storage = storage;
        this.key = key;
    }

    private static JdkClientHttpRequestFactory requestFactory(FileStorageProperties properties) {
        var factory =
                new JdkClientHttpRequestFactory(
                        HttpClient.newBuilder()
                                .connectTimeout(Duration.ofMillis(properties.getConnectTimeoutMs()))
                                .build());
        factory.setReadTimeout(Duration.ofMillis(properties.getReadTimeoutMs()));
        return factory;
    }

    /** Stores one image in the requested size (default: both small and medium). */
    public ApiResponse<UploadResponse> upload(MultipartFile file, String variants) {
        return upload(ApiPaths.STORAGE_UPLOAD, file, variants);
    }

    /** Stores one image in all three sizes: sm, md and o. */
    public ApiResponse<UploadResponse> uploadMulti(MultipartFile file) {
        return upload(ApiPaths.STORAGE_UPLOAD_MULTI, file, null);
    }

    /** Marks an image deleted in Resource Storage. */
    public ApiResponse<AssetResponse> delete(UUID id) {
        return storage.delete()
                .uri(ApiPaths.STORAGE_ASSET, id)
                .header(FileHttp.PROJECT_KEY, key)
                .accept(MediaType.APPLICATION_JSON)
                .exchange(
                        (request, response) ->
                                UpstreamApiResponse.read(
                                        response, new ParameterizedTypeReference<>() {}));
    }

    private ApiResponse<UploadResponse> upload(String path, MultipartFile file, String variants) {
        var body = new MultipartBodyBuilder();
        if (variants != null) body.part(FileHttp.VARIANTS, variants);
        if (file != null) body.part(FileHttp.FILE, file.getResource());
        return storage.post()
                .uri(path)
                .header(FileHttp.PROJECT_KEY, key)
                .accept(MediaType.APPLICATION_JSON)
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .body(body.build())
                .exchange(
                        (request, response) ->
                                UpstreamApiResponse.read(
                                        response, new ParameterizedTypeReference<>() {}));
    }
}
