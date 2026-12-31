package com.shadowtools.free.features.sandbox.service;

import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.auth.service.AuthenticationService;
import com.shadowtools.free.features.sandbox.component.RecordValidator;
import com.shadowtools.free.features.sandbox.mapper.ResourceMediaMapper;
import com.shadowtools.free.features.sandbox.repository.EditRepository;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import com.shadowtools.free.features.sandbox.specification.ResourceSchema;
import com.shadowtools.free.shared.component.ResourceLabels;
import com.shadowtools.free.shared.dto.ApiResponse;
import java.time.Clock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;

/** Validates and persists sandbox resource changes. */
@RequiredArgsConstructor
public abstract class AbstractCrudService {

    protected final ResourceRepository repository;
    protected final AuthenticationService practice;
    protected final Clock clock;
    protected final EditRepository edits;
    protected final SeedRepository samples;
    protected final ObjectMapper json;
    protected final RecordValidator validator;

    protected ObjectNode find(long box, String resource, long id) {
        var row = repository.visible(box, resource).get(id);
        require(row != null, 404, ErrorCode.NOT_FOUND);

        return row;
    }

    /** Deletes a record unless it is a protected seed row or another record still points at it. */
    protected ResponseEntity<? extends ApiResponse<?>> remove(String base, long id, long box, int limit) {
        find(box, base, id);
        require(id > samples.schema(base).getProtectedIdsThrough(), 409, ErrorCode.PROTECTED_RECORD);
        validator.requireNotReferenced(base, id, box);

        // A deleted user also loses the password and tokens
        if (base.equals("users")) {
            practice.clear(box, id);
        }

        // A seed record is hidden for this key only; a record the key created is removed
        if (samples.rows(base).containsKey(id)) {
            repository.save(box, base, id, null, limit);
        } else {
            edits.deleteRecord(box, base, id);
        }

        return ok(null, 200, ResourceLabels.singular(base) + " deleted successfully");
    }

    /** Creates ({@code id == 0}), replaces (PUT) or patches (PATCH) one record. */
    protected ResponseEntity<? extends ApiResponse<?>> write(String base, long id, long box, ObjectNode body, String method, int limit) {
        var rows = repository.visible(box, base);
        var old = rows.get(id);
        if (id != 0) {
            require(old != null, 404, ErrorCode.NOT_FOUND);
        }
        var schema = samples.schema(base);

        // A user's password is not part of the record; it goes to the password store
        String password = base.equals("users") ? body.path("password").asText() : null;
        if (base.equals("users")) {
            body.remove("password");
        }

        // Check the body, then the schema's own rules and uniqueness
        var row = validatedRow(box, body, method, old, schema);
        for (var constraint : schema.getConstraints()) {
            constraint.validate(base, id, row, old);
        }
        validator.requireUnique(row, id, rows.values(), schema.getFields());

        // Stamp the record, then store it
        long key = id == 0 ? repository.next(box) : id;
        String now = clock.instant().toString();
        row.put("id", key).put("createdAt", old == null ? now : old.path("createdAt").asText()).put("updatedAt", now);
        ResourceMediaMapper.apply(base, row, key);
        if (password != null && !password.isEmpty()) {
            practice.password(box, key, password);
        }
        repository.save(box, base, key, row, limit);

        return ok(row, id == 0 ? 201 : 200, ResourceLabels.singular(base) + (id == 0 ? " created" : " updated") + " successfully");
    }

    private ObjectNode validatedRow(long box, ObjectNode body, String method, ObjectNode old, ResourceSchema schema) {
        validator.requireKnownFields(body, schema.getFields());

        // A patch starts from the current record; a create or replace starts from an empty active one
        var row = method.equals("PATCH") ? old.deepCopy() : json.createObjectNode().put("status", "ACTIVE");
        row.setAll(body);
        validator.requireValidValues(body, schema.getFieldTypes());
        validator.requireExistingRelations(row, schema.getRelations(), box);

        return row;
    }
}
