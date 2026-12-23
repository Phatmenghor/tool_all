package com.shadowtools.features.masterdata.dto.request;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.features.masterdata.dto.response.CategoryTranslationDto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.UUID;
import lombok.Data;

/** Editable fields of an existing node; only supplied fields change. */
@Data
public class CategoryUpdateRequest {

    @NotNull private UUID id;

    private CategoryStatus status;

    @Size(min = 2, max = 120)
    private String name;

    @Size(max = 80)
    @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug: lowercase letters, digits and dashes")
    private String slug;

    @Size(max = 40)
    private String icon;

    @Size(max = 1000)
    private String description;

    private Boolean featured;

    @Size(max = 255)
    private String seoTitle;

    @Size(max = 400)
    private String seoDescription;

    @Size(max = 4000)
    private String introContent;

    @Valid private Map<String, CategoryTranslationDto> translations;
}
