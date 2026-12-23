package com.shadowtools.features.masterdata.dto.request;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import lombok.Data;

/** Body that names one node. */
@Data
public class CategoryIdRequest {
    @NotNull private UUID id;
}
