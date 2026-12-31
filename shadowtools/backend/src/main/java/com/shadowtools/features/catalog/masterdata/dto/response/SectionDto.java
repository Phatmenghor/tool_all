package com.shadowtools.features.catalog.masterdata.dto.response;

import com.shadowtools.shared.constants.CategoryConstants;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** A guide section; also the PUT /admin/tools/{id}/sections body (upsert by sectionKey). */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class SectionDto {

    private UUID id;

    @NotBlank(message = "sectionKey is required")
    @Size(max = 80)
    private String sectionKey;

    @Size(max = 40)
    private String sectionType;

    @Size(max = 200)
    private String titleEn;

    @Size(max = 200)
    private String titleKh;

    @Size(max = CategoryConstants.MAX_HTML)
    private String bodyHtmlEn;

    @Size(max = CategoryConstants.MAX_HTML)
    private String bodyHtmlKh;

    @Min(0)
    private int sortOrder;

    private boolean visible;

    public boolean getVisible() {
        return visible;
    }
}
