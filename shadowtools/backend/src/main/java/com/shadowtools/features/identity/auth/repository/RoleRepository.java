package com.shadowtools.features.identity.auth.repository;

import com.shadowtools.features.identity.auth.models.Role;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Queries role records and their assignments. */
@Repository
public interface RoleRepository
        extends JpaRepository<Role, UUID>,
                JpaSpecificationExecutor<Role> {
    List<Role> findAllByIsDeletedFalseOrderByCreatedAtAsc();

    Optional<Role> findByCodeIgnoreCaseAndIsDeletedFalse(String code);

    Optional<Role> findByIdAndIsDeletedFalse(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Role> findLockedByCodeIgnoreCaseAndIsDeletedFalse(String code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Role> findLockedByIdAndIsDeletedFalse(UUID id);

    boolean existsByCodeIgnoreCase(String code);

    @Query("select count(u) from User u where u.role = :code and u.isDeleted = false")
    long countUsers(String code);

    @Query("select u.role, count(u) from User u where u.isDeleted = false and u.role in :codes"
            + " group by u.role")
    List<Object[]> countUsersByRole(List<String> codes);
}
