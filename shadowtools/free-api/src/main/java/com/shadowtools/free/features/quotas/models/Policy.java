package com.shadowtools.free.features.quotas.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** The one row of platform-wide limits and switches (id 1). */
@Entity
@Table(name = "policy")
@Getter
@Setter
@NoArgsConstructor
public class Policy {

    @Id
    private int id;

    private boolean maintenance;
    private boolean ecommerce;
    private boolean movie;

    @Column(name = "max_records")
    private int maxRecords;

    /** Longest retention a key may be given, in days. */
    @Column(name = "max_days")
    private int maxDays;

    @Column(name = "max_keys")
    private int maxKeys;

    @Column(name = "guest_minute")
    private int guestMinute;

    @Column(name = "guest_day")
    private int guestDay;

    @Column(name = "key_minute")
    private int keyMinute;

    @Column(name = "key_day")
    private int keyDay;

    @Column(name = "video_minute")
    private int videoMinute;

    /** Whether a module ("ecommerce", "movie") is switched on; modules without a switch are always on. */
    public boolean isEnabled(String module) {
        return switch (module) {
            case "ecommerce" -> ecommerce;
            case "movie" -> movie;
            default -> true;
        };
    }
}
