package com.shadowtools.features.masterdata.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import lombok.Data;

/** Metadata required to create a planned tool in a category. */
@Data
public class ToolCreateRequest {

    @NotNull private UUID categoryId;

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
