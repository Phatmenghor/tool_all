package com.shadowtools.free.features.quotas.repository;

import com.shadowtools.free.features.quotas.models.Policy;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

/** Reads the platform-wide limits row (maintenance switch, retention, key and request limits). */
public interface PolicyRepository extends JpaRepository<Policy, Integer> {

    @Query("select p from Policy p where p.id = 1")
    Policy current();

    /** Locks the row until the transaction ends, so counting and key creation are serialised. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Policy p where p.id = 1")
    Policy lockCurrent();

    default boolean isMaintenance() {
        return current().isMaintenance();
    }

    default boolean isMovieEnabled() {
        return current().isMovie();
    }

    default int maxDays() {
        return current().getMaxDays();
    }

    default int maxKeys() {
        return current().getMaxKeys();
    }

    default int maxRecords() {
        return current().getMaxRecords();
    }

    default void lock() {
        lockCurrent();
    }
}
