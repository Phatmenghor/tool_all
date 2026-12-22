package com.shadowtools.features.masterdata.dto.request;

import com.shadowtools.enums.ToolStatus;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import lombok.Data;

/** Editable catalog fields for an existing tool. */
@Data
public class ToolUpdateRequest {

    private UUID categoryId;

    @Size(min = 2, max = 160)
    private String name;

    @Size(max = 100)
    @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug: lowercase letters, digits and dashes")
    private String slug;

    @Size(max = 500)
    private String shortDescription;

    private ToolStatus status;
}
