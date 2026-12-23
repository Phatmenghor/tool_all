package com.shadowtools.free.features.quotas.models;

import java.io.Serializable;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

/** One counter row: a key, a day, a method, a route and a status. */
@EqualsAndHashCode
@NoArgsConstructor
@AllArgsConstructor
public class RequestStatId implements Serializable {
    private static final long serialVersionUID = 1L;

    private long boxId;
    private String statDay;
    private String method;
    private String endpoint;
    private int status;
}
