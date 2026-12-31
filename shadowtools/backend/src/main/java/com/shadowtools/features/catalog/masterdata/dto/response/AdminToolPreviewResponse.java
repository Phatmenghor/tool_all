package com.shadowtools.features.catalog.masterdata.dto.response;

import java.util.Map;
import lombok.Value;

/**
 * Staff preview: the customer detail + ALL content (hidden items too), both locales' header texts
 * and honest availability flags.
 */
@Value
public class AdminToolPreviewResponse {

    ToolDetail detail;
    boolean engineAvailable;
    boolean publiclyVisible;
    String effectiveEngineCode;
    String effectiveStrategy;
    ToolContentResponse content;
    Map<String, ToolTranslationDto> translations;

    public boolean getPubliclyVisible() {
        return publiclyVisible;
    }

    public boolean getEngineAvailable() {
        return engineAvailable;
    }
}
