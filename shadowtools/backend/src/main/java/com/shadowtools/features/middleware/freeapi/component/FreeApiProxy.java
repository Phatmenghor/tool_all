package com.shadowtools.features.middleware.freeapi.component;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.security.SecurityUtils;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

/** Calls the internal free-api service; only an allow-listed set of paths is forwarded. */
@Component
@Slf4j
public class FreeApiProxy {
    public static final String ADMIN_SETTINGS_PATH = "/api/v1/admin/free-api";
    private static final Pattern API_KEY_PATH =
            Pattern.compile(
                    "/api/v1/api-keys(?:/all|/[0-9]+(?:/(?:regenerate|extend|enable|disable|revoke|reset|usage|statistics))?)?");
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(2);
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(8);
    private static final int MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
    static final HttpResponse.BodyHandler<byte[]> RESPONSE_BODY_HANDLER =
            HttpResponse.BodyHandlers.limiting(
                    HttpResponse.BodyHandlers.ofByteArray(), MAX_RESPONSE_BYTES);

    private final HttpClient client =
            HttpClient.newBuilder().connectTimeout(CONNECT_TIMEOUT).build();
    private final SecurityUtils security;
    private final String origin;
    private final String token;

    public FreeApiProxy(
            SecurityUtils security,
            @Value("${app.free-api.internal-url}") String origin,
            @Value("${app.free-api.bridge}") String token) {
        this.security = security;
        this.origin = origin;
        this.token = token;
    }

    /** Forwards the request to the configured upstream service as the signed-in user. */
    public ResponseEntity<byte[]> forward(String method, String requestUri, byte[] body) {
        String actor = security.currentUserId().toString();
        String path = targetPath(requestUri);
        if (path == null) return ResponseEntity.notFound().build();
        if (token.length() < 32) throw unavailable();
        try {
            HttpResponse<byte[]> response =
                    client.send(
                            buildRequest(method, path, actor, body),
                            RESPONSE_BODY_HANDLER);
            return ResponseEntity.status(response.statusCode())
                    .cacheControl(CacheControl.noStore())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(response.body());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (IOException e) {
            log.warn("free-api request failed: {}", e.getClass().getSimpleName());
            throw unavailable();
        }
    }

    /** Maps a public path to the internal one, or null when it is not allow-listed. */
    private static String targetPath(String path) {
        if (ADMIN_SETTINGS_PATH.equals(path)) return "/internal/settings";
        return API_KEY_PATH.matcher(path).matches() ? path : null;
    }

    private HttpRequest buildRequest(String method, String path, String actor, byte[] body) {
        return HttpRequest.newBuilder(URI.create(origin + path))
                .timeout(REQUEST_TIMEOUT)
                .header("X-Service-Token", token)
                .header("X-Account", actor)
                .header("Content-Type", MediaType.APPLICATION_JSON_VALUE)
                .method(
                        method,
                        body == null
                                ? HttpRequest.BodyPublishers.noBody()
                                : HttpRequest.BodyPublishers.ofByteArray(body))
                .build();
    }

    private static BusinessException unavailable() {
        return BusinessException.serviceUnavailable(
                "The API key service is temporarily unavailable", "FREE_API_UNAVAILABLE");
    }
}
