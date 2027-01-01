package com.shadowtools.free.features.auth.repository;

import com.shadowtools.free.features.auth.models.ApiKey;
import com.shadowtools.free.features.auth.models.ApiKeyState;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Database access for API keys. */
public interface ApiKeyRepository extends JpaRepository<ApiKey, Long>, JpaSpecificationExecutor<ApiKey> {

    Optional<ApiKey> findByDigest(String digest);

    /** The key with this digest if it is active and has not expired (a time in epoch milliseconds). */
    Optional<ApiKey> findByDigestAndStateAndExpiresGreaterThan(String digest, ApiKeyState state, long now);

    Optional<ApiKey> findByIdAndOwnerId(Long id, String ownerId);

    /** Counts the owner's keys that still count against the per-owner limit. */
    long countByOwnerIdAndExpiresGreaterThanAndStateNot(String ownerId, long now, ApiKeyState state);

    /** Ids of keys whose retention has run out. */
    @Query("select k.id from ApiKey k where k.expires <= :now")
    List<Long> findExpiredIds(@Param("now") long now);

    /** Counts one request and remembers when it happened. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update ApiKey k set k.hits = k.hits + 1, k.lastUsed = :now where k.id = :id")
    int recordHit(@Param("id") long id, @Param("now") long now);

    /** Locks the owner's keys so two parallel creates cannot both pass the limit. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select k from ApiKey k where k.ownerId = :owner order by k.id")
    List<ApiKey> lockByOwner(@Param("owner") String owner);

    /** Requests made with every key. */
    @Query("select coalesce(sum(k.hits), 0) from ApiKey k")
    long totalHits();

    /** Moves the record id counter of a sandbox on by one. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update ApiKey k set k.nextId = k.nextId + 1 where k.id = :id")
    void bumpNextId(@Param("id") long id);

    @Query("select k.nextId from ApiKey k where k.id = :id")
    long nextId(@Param("id") long id);

    Optional<ApiKey> findFirstByOwnerId(String ownerId);
}
