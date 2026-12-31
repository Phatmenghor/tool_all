package com.shadowtools.features.catalog.masterdata.dto.request;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** IDs in the desired display order. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ReorderRequest {

    @NotEmpty(message = "orderedIds is required")
    @Size(max = 500)
    private List<UUID> orderedIds;
}
