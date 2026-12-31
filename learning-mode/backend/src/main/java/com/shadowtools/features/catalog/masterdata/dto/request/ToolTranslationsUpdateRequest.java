package com.shadowtools.features.catalog.masterdata.dto.request;

import com.shadowtools.features.catalog.masterdata.dto.response.ToolTranslationDto;
import jakarta.validation.Valid;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** PUT /admin/tools/{id}/translations body. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class ToolTranslationsUpdateRequest {

    @Valid private ToolTranslationDto en;
    @Valid private ToolTranslationDto kh;
}
