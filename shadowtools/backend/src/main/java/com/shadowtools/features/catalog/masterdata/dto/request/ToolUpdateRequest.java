package com.shadowtools.features.catalog.masterdata.dto.request;

import com.shadowtools.enums.ToolStatus;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import lombok.Data;

/** Editable fields for an existing tool. */
@Data
public class ToolUpdateRequest {

    /** Moves the tool to another subcategory. */
    private UUID subcategoryId;

    @Size(min = 2, max = 160)
    private String name;

    @Size(max = 100)
    @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug: lowercase letters, digits and dashes")
    private String slug;

    @Size(max = 500)
    private String shortDescription;

    private ToolStatus status;

    private Boolean featured;

    private Boolean popular;
}
