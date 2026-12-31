package com.shadowtools.features.catalog.masterdata.dto.response;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Editable localized texts of a node (also used in create and update requests). */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CategoryTranslationDto {

    @Size(max = 120)
    private String name;

    @Size(max = 1000)
    private String description;

    @Size(max = 255)
    private String seoTitle;

    @Size(max = 400)
    private String seoDescription;

    @Size(max = 4000)
    private String introContent;
}
