package com.shadowtools.free.features.auth.repository;

import com.shadowtools.free.features.auth.models.Credential;
import com.shadowtools.free.features.auth.models.CredentialId;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Database access for practice-account passwords. */
public interface CredentialRepository extends JpaRepository<Credential, CredentialId> {

    Optional<Credential> findByBoxIdAndUserId(long boxId, long userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from Credential c where c.boxId = :box and c.userId = :user")
    void deleteFor(@Param("box") long box, @Param("user") long user);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from Credential c where c.boxId = :box")
    void deleteBox(@Param("box") long box);
}
