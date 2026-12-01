package com.shadowtools.features.catalog.repository;

import com.shadowtools.features.catalog.models.CategoryTranslation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface CategoryTranslationRepository extends JpaRepository<CategoryTranslation, UUID> {
    Optional<CategoryTranslation> findByCategoryIdAndLocale(UUID categoryId, String locale);
}
