package com.shadowtools.features.admin.repository;

import com.shadowtools.features.admin.models.SiteSetting;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/** Looks up site settings by their stable keys. */
@Repository
public interface SiteSettingRepository
        extends JpaRepository<SiteSetting, UUID>,
                org.springframework.data.jpa.repository.JpaSpecificationExecutor<SiteSetting> {
    Optional<SiteSetting> findByKey(String key);
}
