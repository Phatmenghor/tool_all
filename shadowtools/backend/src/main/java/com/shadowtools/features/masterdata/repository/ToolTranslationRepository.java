package com.shadowtools.features.masterdata.repository;

import com.shadowtools.features.masterdata.models.ToolTranslation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Queries tool translations by tool and locale. */
public interface ToolTranslationRepository extends JpaRepository<ToolTranslation, UUID> {
    Optional<ToolTranslation> findByToolIdAndLocale(UUID toolId, String locale);

    List<ToolTranslation> findByLocale(String locale);

    List<ToolTranslation> findByLocaleAndToolIdIn(String locale, Collection<UUID> toolIds);
}
