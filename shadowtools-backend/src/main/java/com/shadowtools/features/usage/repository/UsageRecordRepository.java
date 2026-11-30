package com.shadowtools.features.usage.repository;

import com.shadowtools.features.usage.models.UsageRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UsageRecordRepository extends JpaRepository<UsageRecord, UUID> {
    Optional<UsageRecord> findBySubjectKeyAndUsageDay(String subjectKey, LocalDate day);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update UsageRecord u set u.jobsCount = u.jobsCount + 1, u.bytesIn = u.bytesIn + :bytes where u.subjectKey = :key and u.usageDay = :day")
    int increment(@Param("key") String key, @Param("day") LocalDate day, @Param("bytes") long bytes);
}
