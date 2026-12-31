package com.shadowtools.features.catalog.masterdata.dto.response;

import com.shadowtools.shared.constants.CategoryConstants;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** A FAQ item; also the PUT /admin/tools/{id}/faqs body (upsert by id). */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class FaqItemDto {

    private UUID id;

    @NotBlank(message = "questionEn is required")
    @Size(max = 300)
    private String questionEn;

    @Size(max = 300)
    private String questionKh;

    @NotBlank(message = "answerHtmlEn is required")
    @Size(max = CategoryConstants.MAX_HTML)
    private String answerHtmlEn;

    @Size(max = CategoryConstants.MAX_HTML)
    private String answerHtmlKh;

    @Min(0)
    private int sortOrder;

    private boolean active;

    public boolean getActive() {
        return active;
    }
}
