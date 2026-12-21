package com.shadowtools.free.features.sandbox.dto.request;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ResourceRequest {
    @JsonValue
    private ObjectNode fields;

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static ResourceRequest from(ObjectNode fields) {
        return new ResourceRequest(fields);
    }
}
