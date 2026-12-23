package com.shadowtools.free.features.auth.models;

import java.io.Serializable;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

/** Primary key of a practice-account password: the sandbox and the user inside it. */
@EqualsAndHashCode
@NoArgsConstructor
@AllArgsConstructor
public class CredentialId implements Serializable {
    private static final long serialVersionUID = 1L;

    private long boxId;
    private long userId;
}
