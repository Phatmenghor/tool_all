package com.shadowtools.features.usage.component;

import com.shadowtools.features.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.usage.models.ToolUsageLog;
import com.shadowtools.features.usage.repository.ToolUsageLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Stores one opening and moves the tool's own counter in the same short transaction. */
@Component
@RequiredArgsConstructor
public class UsageWriter {

    private final ToolUsageLogRepository logRepository;
    private final ToolDefinitionRepository toolRepository;

    /** A duplicate open id surfaces as a DataIntegrityViolationException when this returns. */
    @Transactional
    public void store(ToolUsageLog row, boolean countForTool) {
        logRepository.saveAndFlush(row);
        if (countForTool) toolRepository.incrementUse(row.getToolSlug());
    }
}
