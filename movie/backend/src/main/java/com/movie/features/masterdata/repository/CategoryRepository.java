package com.movie.features.masterdata.repository;

import com.movie.features.masterdata.models.Category;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.Optional;
import java.util.UUID;

/** Persistence for {@link Category}. */
public interface CategoryRepository
        extends JpaRepository<Category, UUID>, JpaSpecificationExecutor<Category> {
    Optional<Category> findByCategoryIdAndIsDeletedFalse(long categoryId);
}
