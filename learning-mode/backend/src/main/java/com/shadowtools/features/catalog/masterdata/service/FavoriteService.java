package com.shadowtools.features.catalog.masterdata.service;

import com.shadowtools.features.catalog.masterdata.dto.response.ToolSummary;
import java.util.List;
import java.util.UUID;

/** The signed-in user's favorite tools. */
public interface FavoriteService {

    List<ToolSummary> list();

    /** Idempotent: adding a tool that is already a favorite just returns it. */
    ToolSummary add(UUID toolId);

    void remove(UUID toolId);
}
