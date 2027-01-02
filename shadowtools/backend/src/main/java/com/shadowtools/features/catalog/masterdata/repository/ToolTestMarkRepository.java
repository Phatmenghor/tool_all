package com.shadowtools.features.catalog.masterdata.repository;

import com.shadowtools.features.catalog.masterdata.models.ToolTestMark;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

/** Persists the private tool test marks. */
@Repository
public interface ToolTestMarkRepository extends JpaRepository<ToolTestMark, UUID> {
    List<ToolTestMark> findByToolIdIn(Collection<UUID> toolIds);
}
