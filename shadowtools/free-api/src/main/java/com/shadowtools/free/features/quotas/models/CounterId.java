package com.shadowtools.free.features.quotas.models;

import java.io.Serializable;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** Primary key of a request counter: who it counts and the time window it counts in. */
@Getter
@EqualsAndHashCode
@NoArgsConstructor
@AllArgsConstructor
public class CounterId implements Serializable {
    private static final long serialVersionUID = 1L;

    private String scopeKey;
    private long windowStart;
}
