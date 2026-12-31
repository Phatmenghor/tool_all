package com.shadowtools.features.identity.auth.repository;

import com.shadowtools.features.identity.auth.models.User;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Queries accounts by identity and supplies account totals. */
@Repository
public interface UserRepository extends JpaRepository<User, UUID>, JpaSpecificationExecutor<User> {

    Optional<User> findByIdAndIsDeletedFalse(UUID id);

    Optional<User> findByEmailIgnoreCaseAndIsDeletedFalse(String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id and u.isDeleted = false")
    Optional<User> findForUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<User> findLockedByGoogleSubAndIsDeletedFalse(String googleSub);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<User> findLockedByEmailIgnoreCaseAndIsDeletedFalse(String email);

    boolean existsByEmailIgnoreCase(String email);

    /** True when an account still shows the image whose stored path ends with the suffix. */
    boolean existsByAvatarUrlEndingWithOrCoverUrlEndingWith(String avatarSuffix, String coverSuffix);

    long countByIsDeletedFalse();

    /** Rows of [day, count] of sign-ups since the given time. */
    @Query(
            value =
                    "select cast(created_at as date) as d, count(*) from users where is_deleted ="
                        + " false and created_at >= :since group by cast(created_at as date) order"
                        + " by d",
            nativeQuery = true)
    List<Object[]> dailySignups(
            @Param("since")
                    LocalDateTime since);

    long countByIsDeletedFalseAndCreatedAtAfter(LocalDateTime time);
}
