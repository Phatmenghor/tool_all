package com.shadowtools.features.catalog.masterdata.dto.response;

import java.util.List;
import lombok.Value;

/** Localized guide sections and frequently asked questions for a tool. */
@Value
public class ToolContentResponse {

    List<SectionDto> sections;
    List<FaqItemDto> faqs;
}
