package com.shadowtools.free.config;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import com.shadowtools.free.shared.constant.HeaderNames;
import io.swagger.v3.oas.models.*;
import io.swagger.v3.oas.models.media.*;
import io.swagger.v3.oas.models.parameters.*;
import io.swagger.v3.oas.models.security.*;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.stereotype.Component;
import static com.shadowtools.free.shared.constant.PublicResources.GUEST_READABLE;

@Component
@RequiredArgsConstructor
public class OpenApiConfiguration implements OpenApiCustomizer {
    private final SeedRepository samples;

    public void customise(OpenAPI spec) {
        spec.getComponents()
                .addSecuritySchemes(
                        "sandbox",
                        new SecurityScheme()
                                .type(SecurityScheme.Type.APIKEY)
                                .in(SecurityScheme.In.HEADER)
                                .name(HeaderNames.API_KEY))
                .addSecuritySchemes(
                        "account",
                        new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer"))
                .addSecuritySchemes(
                        "practice",
                        new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer"));
        spec.getPaths()
                .forEach(
                        (path, item) ->
                                item.readOperationsMap()
                                        .forEach(
                                                (method, op) -> {
                                                    String route = path.substring(8);
                                                    op.setOperationId(
                                                            (method + " " + path)
                                                                    .toLowerCase(Locale.ROOT)
                                                                    .replaceAll("[^a-z0-9]+", "_")
                                                                    .replaceAll("_$", ""));
                                                    boolean get = method == PathItem.HttpMethod.GET;
                                                    String base =
                                                            samples.resources().stream()
                                                                    .filter(
                                                                            k ->
                                                                                    route.equals(k)
                                                                                            || route
                                                                                                    .startsWith(
                                                                                                            k
                                                                                                                    + "/"))
                                                                    .findFirst()
                                                                    .orElse("");
                                                    boolean account = route.startsWith("api-keys");
                                                    boolean guest =
                                                            get
                                                                    && (GUEST_READABLE.contains(
                                                                                    base)
                                                                            || route.startsWith(
                                                                                    "random/"));
                                                    boolean practice =
                                                            Set.of(
                                                                            "auth/me",
                                                                            "auth/profile",
                                                                            "auth/logout",
                                                                            "auth/change-password")
                                                                    .contains(route);
                                                    var security =
                                                            new SecurityRequirement()
                                                                    .addList(
                                                                            account
                                                                                    ? "account"
                                                                                    : "sandbox");
                                                    if (practice) security.addList("practice");
                                                    if (guest)
                                                        op.addSecurityItem(
                                                                new SecurityRequirement());
                                                    op.addSecurityItem(security);
                                                    op.setSummary(method + " " + route);
                                                    op.setDescription(
                                                            account
                                                                    ? "Use the signed-in website"
                                                                            + " account bridge."
                                                                    : guest
                                                                            ? "Read public samples"
                                                                                  + " or supply a"
                                                                                  + " sandbox key."
                                                                            : practice
                                                                                    ? "Supply your"
                                                                                          + " sandbox"
                                                                                          + " key and"
                                                                                          + " a practice"
                                                                                          + " bearer"
                                                                                          + " token."
                                                                                    : "Requires a"
                                                                                          + " personal"
                                                                                          + " sandbox"
                                                                                          + " key.");
                                                    var example =
                                                            new LinkedHashMap<String, Object>();
                                                    if (!base.isEmpty()) {
                                                        var sample = samples.rows(base).get(1L);
                                                        sample.properties()
                                                                .forEach(
                                                                        e -> {
                                                                            if (!Set.of(
                                                                                            "id",
                                                                                            "createdAt",
                                                                                            "thumbnail",
                                                                                            "poster",
                                                                                            "avatar",
                                                                                            "video")
                                                                                    .contains(
                                                                                            e
                                                                                                    .getKey()))
                                                                                example.put(
                                                                                        e.getKey(),
                                                                                        e
                                                                                                .getValue());
                                                                        });
                                                        if (get
                                                                && (base.equals(route)
                                                                        || route.equals(
                                                                                base + "/all"))) {
                                                            var params =
                                                                    new LinkedHashSet<>(
                                                                            List.of(
                                                                                    "search",
                                                                                    "fields",
                                                                                    "sort",
                                                                                    "order",
                                                                                    "startDate",
                                                                                    "endDate"));
                                                            params.addAll(example.keySet());
                                                            if (base.equals(route))
                                                                params.addAll(
                                                                        List.of("page", "size"));
                                                            if (base.endsWith("products"))
                                                                params.addAll(
                                                                        List.of(
                                                                                "minPrice",
                                                                                "maxPrice"));
                                                            if (example.containsKey("rating"))
                                                                params.add("minRating");
                                                            for (String k : params) {
                                                                Schema<?> type =
                                                                        switch (k) {
                                                                            case "page" ->
                                                                                    new IntegerSchema()
                                                                                            ._default(
                                                                                                    1);
                                                                            case "size" ->
                                                                                    new IntegerSchema()
                                                                                            ._default(
                                                                                                    10);
                                                                            default ->
                                                                                    new StringSchema();
                                                                        };
                                                                op.addParametersItem(
                                                                        new QueryParameter()
                                                                                .name(k)
                                                                                .schema(type));
                                                            }
                                                        }
                                                    }
                                                    if (account) example.put("name", "Workshop");
                                                    if (route.contains("extend")) example.clear();
                                                    if (route.endsWith("extend"))
                                                        example.put("extendDays", 7);
                                                    if (route.endsWith("checkout"))
                                                        example.put("cartId", 1);
                                                    if (route.endsWith("validate")) {
                                                        example.clear();
                                                        example.put("code", "SAVE1");
                                                    }
                                                    if (route.startsWith("auth/")) {
                                                        switch (route) {
                                                            case "auth/register", "auth/login" -> {
                                                                example.put(
                                                                        "username", "student_demo");
                                                                example.put(
                                                                        "email",
                                                                        "demo@example.com");
                                                                example.put("password", "");
                                                            }
                                                            case "auth/profile" ->
                                                                    example.put(
                                                                            "firstName", "Dara");
                                                            case "auth/forgot-password" ->
                                                                    example.put(
                                                                            "email",
                                                                            "demo@example.com");
                                                            case "auth/refresh" ->
                                                                    example.put("refreshToken", "");
                                                            case "auth/reset-password" -> {
                                                                example.put("resetToken", "");
                                                                example.put("newPassword", "");
                                                            }
                                                            case "auth/change-password" -> {
                                                                example.put("currentPassword", "");
                                                                example.put("newPassword", "");
                                                            }
                                                        }
                                                    }
                                                    if (op.getRequestBody() != null
                                                            && op.getRequestBody().getContent()
                                                                    != null
                                                            && !route.startsWith("files/")) {
                                                        ObjectSchema schema = new ObjectSchema();
                                                        for (var field : example.entrySet()) {
                                                            var value = field.getValue();
                                                            schema.addProperty(
                                                                    field.getKey(),
                                                                    value instanceof Number
                                                                                    || value
                                                                                                    instanceof
                                                                                                    JsonNode
                                                                                                            n
                                                                                            && n
                                                                                                    .isNumber()
                                                                            ? new NumberSchema()
                                                                            : new StringSchema());
                                                        }
                                                        op.getRequestBody()
                                                                .setContent(
                                                                        new Content()
                                                                                .addMediaType(
                                                                                        "application/json",
                                                                                        new MediaType()
                                                                                                .schema(
                                                                                                        schema)
                                                                                                .example(
                                                                                                        example)));
                                                    }
                                                }));
    }
}
