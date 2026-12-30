package com.shadowtools.features.testing.dto.response;

import java.util.List;

public record TestImportResult(int imported, int unchanged, List<String> unknownSlugs, int retestFlagged) {}
