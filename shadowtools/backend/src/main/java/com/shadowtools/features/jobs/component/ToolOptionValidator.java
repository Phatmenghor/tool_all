package com.shadowtools.features.jobs.component;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.exception.BusinessException;

import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Checks submitted job options against the tool's own definition before anything is sent to the
 * worker, so every tool answers a bad value the same way (400 INVALID_OPTION) instead of depending
 * on whether its engine happens to read that option on the code path the other options select.
 *
 * <ul>
 *   <li>{@code select}: the value must be one of the declared choices.
 *   <li>{@code number}: the value must be a finite number (a JSON number or a numeric string)
 *       within min/max.
 *   <li>{@code boolean}: true/false (also "true"/"false"/"1"/"0" as sent by plain HTML forms).
 * </ul>
 *
 * Options that are absent, null, or an empty string are left to the engine's defaults / required
 * checks; options the definition does not declare are ignored, as before. Text-like types are
 * free-form and validated by the engine.
 */
public final class ToolOptionValidator {

    private static final Set<String> BOOLEAN_TEXT = Set.of("true", "false", "1", "0");

    private ToolOptionValidator() {}

    /** Checks option values against the tool definition before submission. */
    public static void validate(JsonNode definition, JsonNode options) {
        if (definition == null || options == null || !options.isObject()) return;
        for (JsonNode spec : definition.path("options")) {
            String name = spec.path("name").asText("");
            if (name.isEmpty() || !options.has(name)) continue;
            JsonNode value = options.get(name);
            if (value == null || value.isNull() || value.isTextual() && value.asText().isBlank())
                continue;
            String label = spec.path("label").asText(name);
            switch (spec.path("type").asText("")) {
                case "select" -> checkSelect(spec, value, name, label);
                case "number" -> checkNumber(spec, value, name, label);
                case "boolean" -> checkBoolean(value, name, label);
                default -> {
                    /* text, textarea, password, color, pageRange: free-form, checked by the engine */
                }
            }
        }
    }

    private static void checkSelect(JsonNode spec, JsonNode value, String name, String label) {
        Set<String> allowed = new HashSet<>();
        spec.path("options").forEach(c -> allowed.add(c.path("value").asText()));
        if (allowed.isEmpty()) return;
        if (!value.isValueNode() || !allowed.contains(value.asText())) {
            throw invalid(name, "'" + label + "' must be one of the listed choices.");
        }
    }

    private static void checkNumber(JsonNode spec, JsonNode value, String name, String label) {
        double v;
        if (value.isNumber()) {
            v = value.asDouble();
        } else if (value.isTextual()) {
            try {
                v = Double.parseDouble(value.asText().trim());
            } catch (NumberFormatException e) {
                throw invalid(name, "'" + label + "' must be a number.");
            }
        } else {
            throw invalid(name, "'" + label + "' must be a number.");
        }
        if (Double.isNaN(v) || Double.isInfinite(v))
            throw invalid(name, "'" + label + "' must be a number.");
        JsonNode min = spec.get("min");
        JsonNode max = spec.get("max");
        boolean hasMin = min != null && min.isNumber();
        boolean hasMax = max != null && max.isNumber();
        if (hasMin && v < min.asDouble() || hasMax && v > max.asDouble()) {
            String range =
                    hasMin && hasMax
                            ? "between " + fmt(min) + " and " + fmt(max)
                            : hasMin ? "at least " + fmt(min) : "at most " + fmt(max);
            throw invalid(name, "'" + label + "' must be " + range + ".");
        }
    }

    private static void checkBoolean(JsonNode value, String name, String label) {
        if (value.isBoolean()) return;
        if (value.isTextual()
                && BOOLEAN_TEXT.contains(value.asText().trim().toLowerCase(Locale.ROOT))) return;
        if (value.isIntegralNumber() && (value.asInt() == 0 || value.asInt() == 1)) return;
        throw invalid(name, "'" + label + "' must be true or false.");
    }

    private static String fmt(JsonNode n) {
        return n.isIntegralNumber() ? n.asText() : String.valueOf(n.asDouble());
    }

    private static BusinessException invalid(String option, String message) {
        return BusinessException.badRequest(message, "INVALID_OPTION", Map.of("option", option));
    }
}
