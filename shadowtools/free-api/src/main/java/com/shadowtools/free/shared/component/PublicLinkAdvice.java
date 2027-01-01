package com.shadowtools.free.shared.component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.config.WebIntegrationProperties;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import java.util.Set;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

/**
 * Turns this service's own relative media paths into full links in every answer. The base is the
 * configured public address or, when that is blank, the address this request was called on. Records
 * stay stored as paths, and links that are already absolute are left alone. API answers are never
 * cached (the rate-limit interceptor sends no-store), so one host's links cannot reach another.
 */
@ControllerAdvice
@RequiredArgsConstructor
public class PublicLinkAdvice implements ResponseBodyAdvice<Object> {

    private static final Set<String> LINK_FIELDS = Set.of("avatar", "poster", "video", "thumbnail", "url");
    private static final String OWN_PATH = ApiPaths.API_V1 + "/";

    /** A host name, IPv4 address or bracketed IPv6 address, with an optional port; nothing else. */
    private static final Pattern HOST = Pattern.compile(
            "(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*"
                    + "|\\[[0-9A-Fa-f.]*:[0-9A-Fa-f:.]*\\])"
                    + "(?::(?:6553[0-5]|655[0-2]\\d|65[0-4]\\d{2}|6[0-4]\\d{3}|[1-5]\\d{4}|[1-9]\\d{0,3}))?");

    private static final int MAX_HOST_LENGTH = 255;
    private static final String FORWARDED_PROTO = "X-Forwarded-Proto";

    private final ObjectMapper json;
    private final WebIntegrationProperties web;

    @Override
    public boolean supports(MethodParameter returnType, Class<? extends HttpMessageConverter<?>> converterType) {
        return true;
    }

    @Override
    @SuppressWarnings("unchecked")
    public Object beforeBodyWrite(
            Object body,
            MethodParameter returnType,
            MediaType contentType,
            Class<? extends HttpMessageConverter<?>> converterType,
            ServerHttpRequest request,
            ServerHttpResponse response) {
        String base = baseAddress(request);
        if (base != null && body instanceof ApiResponse<?> envelope && envelope.getData() != null) {
            // A copy: the rows in a list can be the shared sample records themselves
            JsonNode data = json.<JsonNode>valueToTree(envelope.getData()).deepCopy();
            // A list of plain strings is the list of random picture links
            if (expand(data, true, base)) {
                ((ApiResponse<Object>) envelope).setData(data);
            }
        }

        return body;
    }

    /** Rewrites links in place and reports whether anything changed. */
    private boolean expand(JsonNode node, boolean topLevel, String base) {
        boolean changed = false;

        if (node instanceof ObjectNode object) {
            for (var entry : object.properties()) {
                var value = entry.getValue();
                if (LINK_FIELDS.contains(entry.getKey()) && isOwnPath(value)) {
                    entry.setValue(object.textNode(base + value.asText()));
                    changed = true;
                } else {
                    changed |= expand(value, false, base);
                }
            }
        } else if (node instanceof ArrayNode array) {
            for (int i = 0; i < array.size(); i++) {
                if (topLevel && isOwnPath(array.get(i))) {
                    array.set(i, array.textNode(base + array.get(i).asText()));
                    changed = true;
                } else {
                    changed |= expand(array.get(i), false, base);
                }
            }
        }

        return changed;
    }

    private boolean isOwnPath(JsonNode value) {
        return value.isTextual() && value.asText().startsWith(OWN_PATH);
    }

    /**
     * Where links should point, or null to leave them relative. The scheme follows X-Forwarded-Proto,
     * which the API host's proxy overwrites, and the host follows Host, which it preserves.
     * X-Forwarded-Host is not read because that proxy does not set it.
     */
    private String baseAddress(ServerHttpRequest request) {
        if (!web.getPublicUrl().isBlank()) {
            return web.getPublicUrl().replaceAll("/+$", "");
        }

        String host = request.getHeaders().getFirst(HttpHeaders.HOST);
        if (host == null || host.length() > MAX_HOST_LENGTH || !HOST.matcher(host).matches()) {
            return null;
        }

        String forwarded = request.getHeaders().getFirst(FORWARDED_PROTO);
        String scheme = "http".equals(forwarded) || "https".equals(forwarded)
                ? forwarded
                : ((ServletServerHttpRequest) request).getServletRequest().getScheme();

        return scheme + "://" + host;
    }
}
