package com.shadowtools.features.auth.repository;

import com.shadowtools.features.auth.models.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserRepository extends JpaRepository<User, UUID>, JpaSpecificationExecutor<User> {

    Optional<User> findByIdAndIsDeletedFalse(UUID id);

    Optional<User> findByGoogleSubAndIsDeletedFalse(String googleSub);
    Optional<User> findByEmailIgnoreCaseAndIsDeletedFalse(String email);

    boolean existsByEmailIgnoreCase(String email);

    long countByIsDeletedFalse();
}
