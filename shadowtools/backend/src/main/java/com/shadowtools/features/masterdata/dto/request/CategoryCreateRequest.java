package com.shadowtools.features.masterdata.dto.request;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.features.masterdata.dto.response.CategoryTranslationDto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.UUID;
import lombok.Data;

/** Metadata required to create a category (no parent), subcategory or group. */
@Data
public class CategoryCreateRequest {

    /** Empty for a top-level category; a category for a subcategory; a subcategory for a group. */
    private UUID parentId;

    @NotBlank
    @Size(min = 2, max = 120)
    private String name;

    @NotBlank
    @Size(max = 80)
    @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug: lowercase letters, digits and dashes")
    private String slug;

    @Size(max = 40)
    private String icon;

    @Size(max = 1000)
    private String description;

    private CategoryStatus status = CategoryStatus.ACTIVE;

    private Boolean featured = false;

    @Size(max = 255)
    private String seoTitle;

    @Size(max = 400)
    private String seoDescription;

    @Size(max = 4000)
    private String introContent;

    /** Optional texts per locale ("en", "kh"). */
    @Valid private Map<String, CategoryTranslationDto> translations;
}
