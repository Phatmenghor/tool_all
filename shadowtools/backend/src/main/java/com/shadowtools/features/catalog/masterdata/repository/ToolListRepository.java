package com.shadowtools.features.catalog.masterdata.repository;

import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

/** Tool search for list items, without the large JSON columns. */
public interface ToolListRepository {

    /**
     * The same rows, order and total as {@code findAll(spec, pageable)}. The tools are detached,
     * partly filled copies holding only what a list item reads: never save them or use them for
     * anything else.
     */
    Page<ToolDefinition> findListPage(Specification<ToolDefinition> spec, Pageable pageable);
}
