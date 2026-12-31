package com.shadowtools.features.catalog.masterdata.repository;

import com.shadowtools.features.catalog.masterdata.models.CategoryTranslation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Queries category translations by category and locale. */
public interface CategoryTranslationRepository extends JpaRepository<CategoryTranslation, UUID> {
    Optional<CategoryTranslation> findByCategoryIdAndLocale(UUID categoryId, String locale);

    List<CategoryTranslation> findByLocale(String locale);
}
