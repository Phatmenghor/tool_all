package com.shadowtools.features.catalog.shortlink.repository;

import com.shadowtools.features.catalog.shortlink.models.ShortLink;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

public interface ShortLinkRepository extends JpaRepository<ShortLink, UUID> {

    /** Includes soft-deleted rows: a deleted code stays reserved so nobody can take it over. */
    boolean existsByCode(String code);

    Optional<ShortLink> findByCodeAndIsDeletedFalse(String code);

    long countByCreatedAtGreaterThanEqual(LocalDateTime since);

    @Modifying
    @Query("update ShortLink l set l.clickCount = l.clickCount + 1 where l.code = :code")
    int addClick(@Param("code") String code);

    /** The database cascades this delete to daily click counters. */
    @Modifying
    @Query("delete from ShortLink l where l.isDeleted = false and l.expiresAt < :cutoff")
    int deleteExpiredBefore(@Param("cutoff") LocalDateTime cutoff);
}
