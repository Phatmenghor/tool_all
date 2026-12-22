package com.shadowtools.free.features.sandbox.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.Data;

/** One personal change: the record the key created or edited, or a default record the key deleted. */
@Data
public class ExportedRecord {
    private String resource;
    private long id;
    private boolean deleted;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    private ObjectNode record;
}
