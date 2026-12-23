package com.shadowtools.free.features.sandbox.models;

import java.io.Serializable;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

/** Primary key of a sandbox edit: the sandbox, the resource and the record. */
@EqualsAndHashCode
@NoArgsConstructor
@AllArgsConstructor
public class EditId implements Serializable {
    private static final long serialVersionUID = 1L;

    private long boxId;
    private String resource;
    private long recordId;
}
