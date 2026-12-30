package com.shadowtools.free.features.quotas.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** How many requests one scope (key, owner, address or route) made in one time window. */
@Entity
@Table(name = "counters")
@IdClass(CounterId.class)
@Getter
@Setter
@NoArgsConstructor
public class Counter {

    @Id
    @Column(name = "scope_key")
    private String scopeKey;

    @Id
    @Column(name = "window_start")
    private long windowStart;

    @Column(nullable = false)
    private long hits;
}
