package com.shadowtools.free.features.quotas.repository;

import com.shadowtools.free.features.quotas.models.Counter;
import com.shadowtools.free.features.quotas.models.CounterId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Database access for request counters. */
public interface CounterRepository extends JpaRepository<Counter, CounterId> {

    /** Removes the counters of windows that started before {@code before} (epoch milliseconds). */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from Counter c where c.windowStart < :before")
    int deleteOlderThan(@Param("before") long before);
}
