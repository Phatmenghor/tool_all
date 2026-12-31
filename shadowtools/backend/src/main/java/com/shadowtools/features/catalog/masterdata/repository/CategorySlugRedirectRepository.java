package com.shadowtools.features.catalog.masterdata.repository;

import com.shadowtools.features.catalog.masterdata.models.CategorySlugRedirect;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

/** Reads the recorded old category slugs. */
@Repository
public interface CategorySlugRedirectRepository extends JpaRepository<CategorySlugRedirect, UUID> {
    List<CategorySlugRedirect> findByIsDeletedFalseOrderByOldSlugAsc();
}
