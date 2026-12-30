package com.shadowtools.free.features.auth.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** The password check value (a BCrypt hash, never the password) of one practice user in one sandbox. */
@Entity
@Table(name = "credentials")
@IdClass(CredentialId.class)
@Getter
@Setter
@NoArgsConstructor
public class Credential {

    @Id
    @Column(name = "box_id")
    private long boxId;

    @Id
    @Column(name = "user_id")
    private long userId;

    @Column(name = "verification", nullable = false)
    private String verification;
}
