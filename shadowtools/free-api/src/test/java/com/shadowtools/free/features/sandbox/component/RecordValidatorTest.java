package com.shadowtools.free.features.sandbox.component;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;

class RecordValidatorTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final ResourceRepository repository = mock(ResourceRepository.class);
    private final SeedRepository samples = mock(SeedRepository.class);
    private final RecordValidator validator = new RecordValidator(repository, samples);

    private ObjectNode node(String json) throws Exception {
        return (ObjectNode) JSON.readTree(json);
    }

    private int statusOf(Runnable action) {
        return assertThrows(ApiException.class, action::run).getStatus();
    }

    @Test
    void anEmptyBodyOrAnUnknownOrReadOnlyFieldIsRefused() throws Exception {
        Set<String> fields = Set.of("name", "id", "createdAt");

        assertThat(statusOf(() -> validator.requireKnownFields(JSON.createObjectNode(), fields))).isEqualTo(400);
        assertThat(statusOf(() -> validator.requireKnownFields(unchecked("{\"nope\":1}"), fields))).isEqualTo(400);
        assertThat(statusOf(() -> validator.requireKnownFields(unchecked("{\"id\":5}"), fields))).isEqualTo(400);
        validator.requireKnownFields(node("{\"name\":\"x\"}"), fields);
    }

    @Test
    void valuesMustMatchTheirTypes() throws Exception {
        Map<String, Class<?>> types = Map.of("price", Double.class, "active", Boolean.class, "name", String.class);

        validator.requireValidValues(node("{\"price\":1.5,\"active\":true,\"name\":\"ok\"}"), types);
        assertThat(statusOf(() -> validator.requireValidValues(unchecked("{\"price\":\"x\"}"), types))).isEqualTo(400);
        assertThat(statusOf(() -> validator.requireValidValues(unchecked("{\"active\":\"yes\"}"), types))).isEqualTo(400);
        assertThat(statusOf(() -> validator.requireValidValues(unchecked("{\"name\":\" \"}"), types))).isEqualTo(400);
        assertThat(statusOf(() -> validator.requireValidValues(unchecked("{\"name\":\"" + "a".repeat(1001) + "\"}"), types))).isEqualTo(400);
    }

    @Test
    void aRelationMustPointToAVisibleRecord() throws Exception {
        when(repository.visible(1L, "brands")).thenReturn(new TreeMap<>(Map.of(7L, JSON.createObjectNode())));

        validator.requireExistingRelations(node("{\"brandId\":7}"), Map.of("brandId", "brands"), 1L);

        assertThat(statusOf(() -> validator.requireExistingRelations(unchecked("{\"brandId\":8}"), Map.of("brandId", "brands"), 1L))).isEqualTo(422);
        assertThat(statusOf(() -> validator.requireExistingRelations(unchecked("{\"brandId\":\"7\"}"), Map.of("brandId", "brands"), 1L))).isEqualTo(422);
    }

    @Test
    void uniqueFieldsAreRequiredAndCaseInsensitive() throws Exception {
        List<ObjectNode> existing = List.of(node("{\"id\":1,\"email\":\"a@x.com\"}"));

        validator.requireUnique(node("{\"email\":\"b@x.com\"}"), 0, existing, Set.of("email"));
        validator.requireUnique(node("{\"email\":\"A@X.COM\"}"), 1, existing, Set.of("email"));
        assertThat(statusOf(() -> validator.requireUnique(unchecked("{\"email\":\"A@X.COM\"}"), 0, existing, Set.of("email")))).isEqualTo(409);
        assertThat(statusOf(() -> validator.requireUnique(unchecked("{}"), 0, existing, Set.of("email")))).isEqualTo(400);
    }

    private ObjectNode unchecked(String json) {
        try {
            return node(json);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
