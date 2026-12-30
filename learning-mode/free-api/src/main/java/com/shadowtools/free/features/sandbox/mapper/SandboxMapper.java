package com.shadowtools.free.features.sandbox.mapper;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.sandbox.dto.response.ExportedRecord;
import com.shadowtools.free.features.sandbox.models.Edit;
import java.io.IOException;
import java.io.UncheckedIOException;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;
import org.springframework.beans.factory.annotation.Autowired;

/** Maps a stored change to the form a key holder can export. */
@Mapper(unmappedTargetPolicy = ReportingPolicy.IGNORE)
public abstract class SandboxMapper {

    @Autowired
    protected ObjectMapper json;

    @Mapping(target = "id", source = "recordId")
    @Mapping(target = "deleted", expression = "java(edit.getPayload() == null)")
    @Mapping(target = "record", expression = "java(parse(edit.getPayload()))")
    public abstract ExportedRecord toExported(Edit edit);

    /** The stored JSON as a tree; null for a deletion. */
    protected ObjectNode parse(String payload) {
        try {
            return payload == null ? null : (ObjectNode) json.readTree(payload);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
