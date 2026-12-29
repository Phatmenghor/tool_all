package com.shadowtools.features.testing.repository;

import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.testing.models.ToolTestState;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface ToolTestStateRepository
        extends JpaRepository<ToolTestState, UUID>, JpaSpecificationExecutor<ToolTestState> {

    /** Gives every tool without a row one with the defaults (NOT_TESTED), so new tools are listed. */
    @Modifying
    @Query(value = "INSERT INTO tool_test_states (tool_id) SELECT t.id FROM tool_definitions t "
            + "WHERE NOT EXISTS (SELECT 1 FROM tool_test_states s WHERE s.tool_id = t.id) "
            + "ON CONFLICT DO NOTHING", nativeQuery = true)
    void addMissingRows();

    @Query("select t from ToolDefinition t join fetch t.category join fetch t.subcategory "
            + "left join fetch t.group where t.id in ?1")
    List<ToolDefinition> findTools(Collection<UUID> ids);

    @Query("select t.id, t.slug, t.versionLabel from ToolDefinition t where t.isDeleted = false")
    List<Object[]> toolSlugs();
}
