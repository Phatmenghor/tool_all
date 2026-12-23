package com.shadowtools.features.masterdata.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import lombok.Data;

/** Metadata required to create a planned tool inside a subcategory. */
@Data
public class ToolCreateRequest {

    /** Required: a tool always lives in exactly one subcategory. */
    @NotNull private UUID subcategoryId;

    /** Optional group of that subcategory. */
    private UUID groupId;

    @NotBlank
    @Size(min = 2, max = 160)
    private String name;

    @NotBlank
    @Size(max = 100)
    @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug: lowercase letters, digits and dashes")
    private String slug;

    @Size(max = 500)
    private String shortDescription;
}
