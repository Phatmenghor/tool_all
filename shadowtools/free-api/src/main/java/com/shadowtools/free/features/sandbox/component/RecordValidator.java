package com.shadowtools.free.features.sandbox.component;

import static com.shadowtools.free.exception.ApiException.require;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Checks the body of a create, replace or patch of a sandbox record against the resource's schema. */
@Component
@RequiredArgsConstructor
public class RecordValidator {

    private final ResourceRepository repository;
    private final SeedRepository samples;

    /** The body must be non-empty and only use writable fields. */
    public void requireKnownFields(ObjectNode body, Set<String> fields) {
        require(!body.isEmpty(), 400, ErrorCode.BODY_REQUIRED);

        for (var entry : body.properties()) {
            String name = entry.getKey();
            boolean writable = fields.contains(name) && !List.of("id", "createdAt", "updatedAt").contains(name);
            require(writable, 400, ErrorCode.INVALID_FIELD, name, name + " is not a writable field");
        }
    }

    /** Numbers must be finite, booleans real booleans, text non-blank and at most 1000 characters. */
    public void requireValidValues(ObjectNode body, Map<String, Class<?>> types) {
        for (var entry : body.properties()) {
            var value = entry.getValue();
            var expected = types.get(entry.getKey());
            boolean valid;

            if (Number.class.isAssignableFrom(expected)) {
                valid = value.isNumber() && Double.isFinite(value.asDouble());
            } else if (expected == Boolean.class) {
                valid = value.isBoolean();
            } else {
                valid = value.isTextual() && !value.asText().isBlank() && value.asText().length() <= 1000;
            }

            require(valid, 400, ErrorCode.INVALID_VALUE, entry.getKey(), entry.getKey() + " has an invalid value");
        }
    }

    /** Every foreign key must point to a record visible in this sandbox (422 otherwise). */
    public void requireExistingRelations(ObjectNode row, Map<String, String> relations, long box) {
        for (var link : relations.entrySet()) {
            var ref = row.path(link.getKey());
            boolean exists = ref.isIntegralNumber() && ref.canConvertToLong() && repository.visible(box, link.getValue()).containsKey(ref.asLong());
            require(exists, 422, ErrorCode.INVALID_RELATION, link.getKey(), link.getKey() + " must point to an existing record");
        }
    }

    /** username, email and code are required and unique (case-insensitive) when the schema has them. */
    public void requireUnique(ObjectNode row, long id, Collection<ObjectNode> existing, Set<String> fields) {
        for (String field : List.of("username", "email", "code")) {
            if (!fields.contains(field)) {
                continue;
            }

            require(row.has(field), 400, ErrorCode.REQUIRED_FIELD, field, field + " is required");
            boolean taken = existing.stream()
                    .anyMatch(r -> r.path("id").asLong() != id && r.path(field).asText().equalsIgnoreCase(row.path(field).asText()));
            require(!taken, 409, ErrorCode.DUPLICATE, field, field + " already exists");
        }
    }

    /** Rejects a delete (409 IN_USE) while any child resource still points at the record. */
    public void requireNotReferenced(String base, long id, long box) {
        for (String child : samples.resources()) {
            samples.schema(child).getRelations().forEach((field, parent) -> {
                if (parent.equals(base)) {
                    boolean referenced = repository.visible(box, child).values().stream().anyMatch(r -> r.path(field).asLong() == id);
                    require(!referenced, 409, ErrorCode.IN_USE);
                }
            });
        }
    }
}
