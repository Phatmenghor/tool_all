package com.shadowtools.free.features.sandbox.repository;

import static com.shadowtools.free.exception.ApiException.require;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.auth.repository.ApiKeyRepository;
import com.shadowtools.free.features.sandbox.models.Edit;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.SortedMap;
import java.util.TreeMap;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Overlays a sandbox's edits and deletions on the shared seed records. */
@Component
@RequiredArgsConstructor
public class ResourceRepository {

    private final EditRepository edits;
    private final ApiKeyRepository keys;
    private final SeedRepository samples;
    private final ObjectMapper json;

    /** The seed records of a resource with the sandbox's changes applied; box 0 is a guest and sees the seed only. */
    public SortedMap<Long, ObjectNode> visible(long box, String base) {
        SortedMap<Long, ObjectNode> rows = new TreeMap<>(samples.rows(base));
        if (box == 0) {
            return rows;
        }

        // A null payload hides the seed record; any other payload replaces or adds it
        for (Edit edit : edits.findByBoxIdAndResource(box, base)) {
            if (edit.getPayload() == null) {
                rows.remove(edit.getRecordId());
            } else {
                rows.put(edit.getRecordId(), read(edit.getPayload()));
            }
        }

        return rows;
    }

    /** Stores a record (or null to hide a seed record) in the sandbox; 429 when the sandbox is full. */
    public void save(long box, String base, long id, ObjectNode row, int limit) {
        require(box > 0, 401, ErrorCode.API_KEY_REQUIRED);

        // Replace any earlier edit of this record, then check the sandbox still has room
        edits.deleteRecord(box, base, id);
        require(edits.countByBoxId(box) < limit, 429, ErrorCode.RECORD_LIMIT);
        edits.save(new Edit(box, base, id, row == null ? null : row.toString()));
    }

    /** The next unused record id of the sandbox. */
    public long next(long box) {
        keys.bumpNextId(box);

        return keys.nextId(box);
    }

    private ObjectNode read(String payload) {
        try {
            return (ObjectNode) json.readTree(payload);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
