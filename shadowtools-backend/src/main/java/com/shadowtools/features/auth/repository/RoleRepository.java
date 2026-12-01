package com.shadowtools.features.auth.repository;

import com.shadowtools.features.auth.models.Role;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface RoleRepository extends JpaRepository<Role, UUID> {
    List<Role> findAllByIsDeletedFalseOrderByCreatedAtAsc();
    Optional<Role> findByCodeIgnoreCaseAndIsDeletedFalse(String code);
    Optional<Role> findByIdAndIsDeletedFalse(UUID id);
    boolean existsByCodeIgnoreCase(String code);

    @Query("select r from Role r where r.isDeleted = false and (lower(r.name) like :q or lower(r.code) like :q or lower(coalesce(r.description, '')) like :q)")
    org.springframework.data.domain.Page<Role> search(@org.springframework.data.repository.query.Param("q") String q, org.springframework.data.domain.Pageable pageable);

    @Query("select count(u) from User u where u.role = :code and u.isDeleted = false")
    long countUsers(String code);
}
