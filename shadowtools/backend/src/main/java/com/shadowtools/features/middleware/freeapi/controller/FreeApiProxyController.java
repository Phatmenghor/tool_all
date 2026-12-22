package com.shadowtools.features.middleware.freeapi.controller;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.security.SecurityUtils;
import jakarta.servlet.http.HttpServletRequest;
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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

/**
 * Forwards API-key management and free-api settings calls to the internal free-api service on
 * behalf of the signed-in user. Only an allow-listed set of paths is proxied.
 */
@RestController
@Slf4j
public class FreeApiProxyController {
    private static final String ADMIN_SETTINGS_PATH = "/api/v1/admin/free-api";
    private static final String INTERNAL_SETTINGS_PATH = "/internal/settings";
    private static final Pattern API_KEY_PATH =
            Pattern.compile(
                    "/api/v1/api-keys(?:/all|/[0-9]+(?:/(?:regenerate|extend|enable|disable|revoke|reset|usage|statistics))?)?");
    private static final int MIN_TOKEN_LENGTH = 32;
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(2);
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(8);
    private static final String UNAVAILABLE_CODE = "FREE_API_UNAVAILABLE";

    private final HttpClient client =
            HttpClient.newBuilder().connectTimeout(CONNECT_TIMEOUT).build();
    private final SecurityUtils security;
    private final String origin;
    private final String token;

    public FreeApiProxyController(
            SecurityUtils security,
            @Value("${app.free-api.internal-url}") String origin,
            @Value("${app.free-api.bridge}") String token) {
        this.security = security;
        this.origin = origin;
        this.token = token;
    }

    /** Forwards the public API request to the configured upstream service. */
    @RequestMapping(
            value = {"/api/v1/api-keys", "/api/v1/api-keys/**", ADMIN_SETTINGS_PATH},
            method = {
                RequestMethod.GET,
                RequestMethod.POST,
                RequestMethod.PUT,
                RequestMethod.PATCH,
                RequestMethod.DELETE
            })
    public ResponseEntity<byte[]> forward(
            HttpServletRequest request, @RequestBody(required = false) byte[] body) {
        String actor = security.currentUserId().toString();
        String path = targetPath(request.getRequestURI());
        if (path == null) return ResponseEntity.notFound().build();
        if (token.length() < MIN_TOKEN_LENGTH) throw unavailable();
        try {
            HttpResponse<byte[]> response =
                    client.send(
                            buildRequest(request.getMethod(), path, actor, body),
                            HttpResponse.BodyHandlers.ofByteArray());
            return ResponseEntity.status(response.statusCode())
                    .cacheControl(CacheControl.noStore())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(response.body());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (IOException e) {
            log.warn("free-api unreachable: {}", e.getClass().getSimpleName());
            throw unavailable();
        }
    }

    /** Maps a public path to the internal one, or null when it is not allow-listed. */
    private static String targetPath(String path) {
        if (ADMIN_SETTINGS_PATH.equals(path)) return INTERNAL_SETTINGS_PATH;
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
                "The API key service is temporarily unavailable", UNAVAILABLE_CODE);
    }
}
