package com.shadowtools.features.auth.repository;

import com.shadowtools.features.auth.models.Role;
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

    boolean existsByCodeIgnoreCase(String code);

    @Query("select count(u) from User u where u.role = :code and u.isDeleted = false")
    long countUsers(String code);
}
