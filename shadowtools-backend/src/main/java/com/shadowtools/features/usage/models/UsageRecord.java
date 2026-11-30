package com.shadowtools.features.usage.models;

import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;

@Entity
@Table(name = "usage_records", uniqueConstraints = @UniqueConstraint(name = "uk_usage_subject_day", columnNames = {"subject_key", "usage_day"}))
@Getter @Setter @NoArgsConstructor
public class UsageRecord extends BaseUUIDEntity {
    /** "user:<uuid>" or "ip:<salted hash>". */
    @Column(name = "subject_key", nullable = false, length = 80) private String subjectKey;
    @Column(name = "usage_day", nullable = false) private LocalDate usageDay;
    @Column(name = "jobs_count", nullable = false) private Integer jobsCount = 0;
    @Column(name = "bytes_in", nullable = false) private Long bytesIn = 0L;
}
