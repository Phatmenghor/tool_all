package com.shadowtools.features.content.repository;

import com.shadowtools.features.content.models.SiteSetting;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface SiteSettingRepository extends JpaRepository<SiteSetting, UUID> {
    Optional<SiteSetting> findByKey(String key);

    @org.springframework.data.jpa.repository.Query("select s from SiteSetting s where s.isDeleted = false and (lower(s.key) like :q or lower(coalesce(s.description, '')) like :q or lower(coalesce(s.value, '')) like :q)")
    org.springframework.data.domain.Page<SiteSetting> search(@org.springframework.data.repository.query.Param("q") String q, org.springframework.data.domain.Pageable pageable);
}
