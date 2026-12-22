package com.shadowtools.free.features.sandbox.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.auth.service.AuthenticationService;
import com.shadowtools.free.features.sandbox.mapper.ResourceMediaMapper;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import com.shadowtools.free.features.sandbox.specification.ResourceSchema;
import com.shadowtools.free.shared.component.ResourceLabels;
import com.shadowtools.free.shared.dto.ApiResponse;
import java.time.Clock;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Validates and persists sandbox resource changes. */
@RequiredArgsConstructor
public abstract class AbstractCrudService {
    private static final int MAX_TEXT = 1000;
    private static final List<String> UNIQUE_FIELDS = List.of("username", "email", "code");

    protected final ResourceRepository repository;
    protected final AuthenticationService practice;
    protected final Clock clock;
    protected final JdbcTemplate db;
    protected final SeedRepository samples;
    protected final ObjectMapper json;

    protected ObjectNode find(long box, String resource, long id) {
        var row = repository.visible(box, resource).get(id);
        require(row != null, 404, ErrorCode.NOT_FOUND);
        return row;
    }

    /** Deletes a record unless it is a protected seed row or another record still points at it. */
    protected ResponseEntity<? extends ApiResponse<?>> remove(
            String base, long id, long box, int limit) {
        find(box, base, id);
        require(
                id > samples.schema(base).getProtectedIdsThrough(),
                409,
                ErrorCode.PROTECTED_RECORD);
        requireNotReferenced(base, id, box);
        if (base.equals("users")) practice.clear(box, id);
        if (samples.rows(base).containsKey(id)) repository.save(box, base, id, null, limit);
        else
            db.update(
                    "delete from edits where box_id=? and resource=? and record_id=?",
                    box,
                    base,
                    id);
        return ok(null, 200, ResourceLabels.singular(base) + " deleted successfully");
    }

    /** Rejects the delete (409 IN_USE) while any child resource references the record. */
    private void requireNotReferenced(String base, long id, long box) {
        for (String child : samples.resources())
            samples.schema(child)
                    .getRelations()
                    .forEach(
                            (field, parent) -> {
                                if (parent.equals(base))
                                    require(
                                            repository.visible(box, child).values().stream()
                                                    .noneMatch(r -> r.path(field).asLong() == id),
                                            409,
                                            ErrorCode.IN_USE);
                            });
    }

    /** Creates ({@code id == 0}), replaces (PUT) or patches (PATCH) one record. */
    protected ResponseEntity<? extends ApiResponse<?>> write(
            String base, long id, long box, ObjectNode b, String method, int limit) {
        var rows = repository.visible(box, base);
        var old = rows.get(id);
        if (id != 0) require(old != null, 404, ErrorCode.NOT_FOUND);
        var schema = samples.schema(base);
        String password = base.equals("users") ? b.path("password").asText() : null;
        if (base.equals("users")) b.remove("password");
        var row = validatedRow(box, b, method, old, schema);
        for (var constraint : schema.getConstraints()) constraint.validate(base, id, row, old);
        requireUnique(row, id, rows.values(), schema.getFields());
        long key = id == 0 ? repository.next(box) : id;
        String now = clock.instant().toString();
        row.put("id", key)
                .put("createdAt", old == null ? now : old.path("createdAt").asText())
                .put("updatedAt", now);
        ResourceMediaMapper.apply(base, row, key);
        if (password != null && !password.isEmpty()) practice.password(box, key, password);
        repository.save(box, base, key, row, limit);
        return ok(
                row,
                id == 0 ? 201 : 200,
                ResourceLabels.singular(base) + (id == 0 ? " created" : " updated") + " successfully");
    }

    private ObjectNode validatedRow(
            long box, ObjectNode b, String method, ObjectNode old, ResourceSchema schema) {
        requireKnownFields(b, schema.getFields());
        var row =
                method.equals("PATCH")
                        ? old.deepCopy()
                        : json.createObjectNode().put("status", "ACTIVE");
        row.setAll(b);
        requireValidValues(b, schema.getFieldTypes());
        requireExistingRelations(row, schema.getRelations(), box);
        return row;
    }

    /** Body must be non-empty and only use writable fields. */
    private void requireKnownFields(ObjectNode b, Set<String> fields) {
        require(!b.isEmpty(), 400, ErrorCode.BODY_REQUIRED);
        for (var entry : b.properties()) {
            String name = entry.getKey();
            require(
                    fields.contains(name)
                            && !name.equals("id")
                            && !name.equals("createdAt")
                            && !name.equals("updatedAt"),
                    400,
                    ErrorCode.INVALID_FIELD,
                    name,
                    name + " is not a writable field");
        }
    }

    /** Numbers must be finite, booleans real booleans, text non-blank and short. */
    private void requireValidValues(ObjectNode b, Map<String, Class<?>> types) {
        for (var entry : b.properties()) {
            var value = entry.getValue();
            var expected = types.get(entry.getKey());
            boolean valid;
            if (Number.class.isAssignableFrom(expected))
                valid = value.isNumber() && Double.isFinite(value.asDouble());
            else if (expected == Boolean.class) valid = value.isBoolean();
            else
                valid =
                        value.isTextual()
                                && !value.asText().isBlank()
                                && value.asText().length() <= MAX_TEXT;
            require(
                    valid,
                    400,
                    ErrorCode.INVALID_VALUE,
                    entry.getKey(),
                    entry.getKey() + " has an invalid value");
        }
    }

    /** Every foreign key must point to a record visible in this sandbox (422 otherwise). */
    private void requireExistingRelations(ObjectNode row, Map<String, String> relations, long box) {
        for (var link : relations.entrySet()) {
            var ref = row.path(link.getKey());
            require(
                    ref.isIntegralNumber()
                            && ref.canConvertToLong()
                            && repository.visible(box, link.getValue()).containsKey(ref.asLong()),
                    422,
                    ErrorCode.INVALID_RELATION,
                    link.getKey(),
                    link.getKey() + " must point to an existing record");
        }
    }

    /**
     * username, email and code are required and unique (case-insensitive) when present in the
     * schema.
     */
    private void requireUnique(
            ObjectNode row,
            long id,
            Collection<ObjectNode> existing,
            Set<String> fields) {
        for (String field : UNIQUE_FIELDS)
            if (fields.contains(field)) {
                require(
                        row.has(field),
                        400,
                        ErrorCode.REQUIRED_FIELD,
                        field,
                        field + " is required");
                require(
                        existing.stream()
                                .noneMatch(
                                        r ->
                                                r.path("id").asLong() != id
                                                        && r.path(field)
                                                                .asText()
                                                                .equalsIgnoreCase(
                                                                        row.path(field).asText())),
                        409,
                        ErrorCode.DUPLICATE,
                        field,
                        field + " already exists");
            }
    }
}
