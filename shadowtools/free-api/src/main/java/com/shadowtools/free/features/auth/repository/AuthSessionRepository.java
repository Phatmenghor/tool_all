package com.shadowtools.free.features.auth.repository;

import com.shadowtools.free.features.auth.models.AuthSession;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Database access for practice sign-in tokens. */
public interface AuthSessionRepository extends JpaRepository<AuthSession, String> {

    /** A live token of the given purpose in the given sandbox. */
    Optional<AuthSession> findByBoxIdAndDigestAndPurposeAndExpiresGreaterThan(long boxId, String digest, String purpose, long now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from AuthSession s where s.boxId = :box and s.userId = :user")
    void deleteForUser(@Param("box") long box, @Param("user") long user);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from AuthSession s where s.boxId = :box and s.digest = :digest")
    void deleteToken(@Param("box") long box, @Param("digest") String digest);

    /** Removes tokens that ran out before {@code now} (epoch milliseconds). */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from AuthSession s where s.expires <= :now")
    int deleteExpired(@Param("now") long now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from AuthSession s where s.boxId = :box")
    void deleteBox(@Param("box") long box);
}
