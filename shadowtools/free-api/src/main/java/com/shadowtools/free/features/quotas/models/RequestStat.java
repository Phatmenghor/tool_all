package com.shadowtools.free.features.quotas.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** How many requests a key made on one day to one route with one outcome, and their summed response time. */
@Entity
@Table(name = "request_stats")
@IdClass(RequestStatId.class)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class RequestStat {

    @Id
    @Column(name = "box_id")
    private long boxId;

    @Id
    @Column(name = "stat_day")
    private String statDay;

    @Id
    private String method;

    @Id
    private String endpoint;

    @Id
    private int status;

    private long hits;

    private long millis;
}
