package com.shadowtools.features.masterdata.repository;

import com.shadowtools.features.masterdata.models.CatalogTranslation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Queries catalog translations by catalog and locale. */
public interface CatalogTranslationRepository extends JpaRepository<CatalogTranslation, UUID> {
    Optional<CatalogTranslation> findByCatalogIdAndLocale(UUID catalogId, String locale);

    List<CatalogTranslation> findByLocale(String locale);
}
