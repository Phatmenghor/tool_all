package com.movie.features.masterdata.repository;

import com.movie.features.masterdata.models.NamedCatalogEntry;
import com.movie.shared.domain.BaseUUIDEntity;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.repository.NoRepositoryBean;

import java.util.Optional;
import java.util.UUID;

/** Queries shared by the category, movie type and movie group repositories. */
@NoRepositoryBean
public interface NamedCatalogRepository<E extends BaseUUIDEntity & NamedCatalogEntry>
        extends JpaRepository<E, UUID>, JpaSpecificationExecutor<E> {
    /** Finds a not-deleted record by its numeric catalog id. */
    Optional<E> findByCatalogIdAndIsDeletedFalse(long catalogId);
}
