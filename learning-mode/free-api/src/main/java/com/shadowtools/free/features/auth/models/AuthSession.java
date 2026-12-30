package com.shadowtools.free.features.auth.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** A practice sign-in token (stored only as a hash) of one user: access, refresh or password reset. */
@Entity
@Table(name = "sessions")
@Getter
@Setter
@NoArgsConstructor
public class AuthSession {

    @Id
    @Column(name = "digest")
    private String digest;

    @Column(name = "box_id", nullable = false)
    private long boxId;

    @Column(name = "user_id", nullable = false)
    private long userId;

    @Column(name = "purpose", nullable = false)
    private String purpose;

    /** Expiry in epoch milliseconds. */
    @Column(name = "expires", nullable = false)
    private long expires;
}
