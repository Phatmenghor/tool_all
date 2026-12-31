package com.shadowtools.features.catalog.masterdata.dto.response;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** One locale's editable header + SEO texts (tool_translations). */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ToolTranslationDto {

    @Size(max = 160)
    private String name;

    @Size(max = 500)
    private String shortDescription;

    @Size(max = 255)
    private String seoTitle;

    @Size(max = 400)
    private String seoDescription;
}
