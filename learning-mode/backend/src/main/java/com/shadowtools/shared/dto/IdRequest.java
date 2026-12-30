package com.shadowtools.shared.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.util.UUID;

/** Request body that names one record by id. */
@Data
public class IdRequest {

    @NotNull private UUID id;
}
