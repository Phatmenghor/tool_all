package com.shadowtools.features.testing.repository;

import com.shadowtools.features.testing.models.ToolTestHistory;
import java.util.UUID;
import org.springframework.data.repository.Repository;

/** Append only: history entries are never updated or deleted. */
public interface ToolTestHistoryRepository extends Repository<ToolTestHistory, UUID> {
    ToolTestHistory save(ToolTestHistory entry);
}
