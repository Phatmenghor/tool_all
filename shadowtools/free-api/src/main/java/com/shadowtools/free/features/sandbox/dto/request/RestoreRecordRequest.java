package com.shadowtools.free.features.sandbox.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.Data;

/** Body of POST /sandbox/restore: which default record to bring back. */
@Data
public class RestoreRecordRequest {

    @NotBlank(message = "resource is required")
    private String resource;

    @NotNull(message = "id is required")
    @Positive(message = "id must be greater than zero")
    private Long id;
}
