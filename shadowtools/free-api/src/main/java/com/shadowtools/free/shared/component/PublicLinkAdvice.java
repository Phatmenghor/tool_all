package com.shadowtools.free.shared.component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.config.WebIntegrationProperties;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

/**
 * Turns this service's own relative media paths into full links in every answer. The base is the
 * configured public address, never the request's Host header. Records stay stored as paths, and
 * links that are already absolute are left alone.
 */
@ControllerAdvice
@RequiredArgsConstructor
public class PublicLinkAdvice implements ResponseBodyAdvice<Object> {

    private static final Set<String> LINK_FIELDS = Set.of("avatar", "poster", "video", "thumbnail", "url");
    private static final String OWN_PATH = ApiPaths.API_V1 + "/";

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
        if (body instanceof ApiResponse<?> envelope && envelope.getData() != null) {
            // A copy: the rows in a list can be the shared sample records themselves
            JsonNode data = json.<JsonNode>valueToTree(envelope.getData()).deepCopy();
            // A list of plain strings is the list of random picture links
            if (expand(data, true)) {
                ((ApiResponse<Object>) envelope).setData(data);
            }
        }

        return body;
    }

    /** Rewrites links in place and reports whether anything changed. */
    private boolean expand(JsonNode node, boolean topLevel) {
        boolean changed = false;

        if (node instanceof ObjectNode object) {
            for (var entry : object.properties()) {
                var value = entry.getValue();
                if (LINK_FIELDS.contains(entry.getKey()) && isOwnPath(value)) {
                    entry.setValue(object.textNode(link(value.asText())));
                    changed = true;
                } else {
                    changed |= expand(value, false);
                }
            }
        } else if (node instanceof ArrayNode array) {
            for (int i = 0; i < array.size(); i++) {
                if (topLevel && isOwnPath(array.get(i))) {
                    array.set(i, array.textNode(link(array.get(i).asText())));
                    changed = true;
                } else {
                    changed |= expand(array.get(i), false);
                }
            }
        }

        return changed;
    }

    private boolean isOwnPath(JsonNode value) {
        return value.isTextual() && value.asText().startsWith(OWN_PATH);
    }

    private String link(String path) {
        return web.getPublicUrl().replaceAll("/+$", "") + path;
    }
}
