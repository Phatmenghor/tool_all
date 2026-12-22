package com.shadowtools.features.jobs.component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.exception.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Bad option values are refused with a structured 400 INVALID_OPTION; valid, absent and free-form
 * values pass.
 */
class ToolOptionValidatorTest {

    private static final ObjectMapper M = new ObjectMapper();
    private static final JsonNode DEF =
            json(
                    """
                    {"options":[
                      {"name":"dpi","label":"Quality","type":"select","default":"150","options":[{"value":"72"},{"value":"150"},{"value":"300"}]},
                      {"name":"quality","label":"JPEG quality","type":"number","default":85,"min":30,"max":100},
                      {"name":"angle","label":"Angle","type":"number","min":-180},
                      {"name":"loose","label":"Loose","type":"number"},
                      {"name":"flatten","label":"Flatten","type":"boolean","default":false},
                      {"name":"title","label":"Title","type":"text"}
                    ]}\
                    """);

    private static JsonNode json(String s) {
        try {
            return M.readTree(s);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static void ok(String options) {
        assertThatCode(() -> ToolOptionValidator.validate(DEF, json(options)))
                .doesNotThrowAnyException();
    }

    private static void bad(String options, String option) {
        assertThatThrownBy(() -> ToolOptionValidator.validate(DEF, json(options)))
                .isInstanceOfSatisfying(
                        BusinessException.class,
                        e -> {
                            assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                            assertThat(e.getErrorCode()).isEqualTo("INVALID_OPTION");
                            assertThat(e.getMessage()).isNotBlank();
                            assertThat(e.getDetails()).asString().contains(option);
                        });
    }

    @Test
    void acceptsValidAbsentAndUndeclaredValues() {
        ok("{}");
        ok(
                "{\"dpi\":\"300\",\"quality\":30,\"angle\":-180,\"loose\":1e6,\"flatten\":true,\"title\":\"anything\"}");
        ok("{\"dpi\":300,\"quality\":\"100\",\"flatten\":\"false\"}"); // numbers/strings as
        // plain forms send them
        ok("{\"quality\":null,\"dpi\":\"\",\"loose\":\"\"}"); // unset -> engine default
        ok("{\"somethingElse\":[1,2,3]}"); // not declared -> ignored as before
    }

    @Test
    void refusesInvalidSelectChoice() {
        bad("{\"dpi\":\"9999\"}", "dpi");
        bad("{\"dpi\":[\"150\"]}", "dpi");
    }

    @Test
    void refusesOutOfRangeNumbers() {
        bad("{\"quality\":101}", "quality");
        bad("{\"quality\":29.5}", "quality");
        bad("{\"angle\":-181}", "angle");
    }

    @Test
    void refusesWrongTypes() {
        bad("{\"quality\":\"high\"}", "quality");
        bad("{\"loose\":\"NaN\"}", "loose");
        bad("{\"loose\":{\"v\":1}}", "loose");
        bad("{\"flatten\":\"maybe\"}", "flatten");
        bad("{\"flatten\":7}", "flatten");
    }
}
