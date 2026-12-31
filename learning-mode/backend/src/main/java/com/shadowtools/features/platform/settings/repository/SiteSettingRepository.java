package com.shadowtools.features.platform.settings.repository;

import com.shadowtools.features.platform.settings.models.SiteSetting;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Looks up site settings by their stable keys. */
@Repository
public interface SiteSettingRepository
        extends JpaRepository<SiteSetting, UUID>,
                JpaSpecificationExecutor<SiteSetting> {
    Optional<SiteSetting> findByKey(String key);

    List<SiteSetting> findByKeyIn(Collection<String> keys);
}
