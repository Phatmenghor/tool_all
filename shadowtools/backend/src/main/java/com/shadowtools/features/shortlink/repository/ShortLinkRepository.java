package com.shadowtools.features.shortlink.repository;

import com.shadowtools.features.shortlink.models.ShortLink;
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

    /** Codes of links that expired before the cutoff (for the cleanup job). */
    @Query("select l.code from ShortLink l where l.expiresAt is not null and l.expiresAt < :cutoff")
    java.util.List<String> findCodesExpiredBefore(@Param("cutoff") LocalDateTime cutoff);

    @Modifying
    @Query("delete from ShortLink l where l.code in :codes")
    int deleteByCodes(@Param("codes") java.util.Collection<String> codes);
}
