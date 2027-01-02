package com.shadowtools.features.catalog.masterdata.dto.response;

import com.shadowtools.enums.ToolTestStatus;
import java.util.UUID;

public record ToolTestStatusResponse(UUID id, ToolTestStatus testStatus) {}
