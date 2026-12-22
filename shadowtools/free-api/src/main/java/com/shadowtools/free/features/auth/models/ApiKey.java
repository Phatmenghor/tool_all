package com.shadowtools.free.features.auth.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** A personal API key and the sandbox it opens (table "boxes"). The secret itself is never stored, only its hash. */
@Entity
@Table(name = "boxes")
@Getter
@Setter
@NoArgsConstructor
public class ApiKey {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "owner_id", nullable = false, updatable = false)
    private String ownerId;

    @Column(nullable = false, unique = true)
    private String digest;

    /** Last characters of the secret, shown masked in listings. */
    @Column(nullable = false)
    private String suffix;

    @Column(name = "label", nullable = false)
    private String name;

    @Column(nullable = false)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "state", nullable = false)
    private ApiKeyState state;

    @Column(name = "created_at", nullable = false, updatable = false)
    private long createdAt;

    /** Expiry time in epoch milliseconds. */
    @Column(nullable = false)
    private long expires;

    @Column(name = "last_used")
    private Long lastUsed;

    /** Request counter; changed only by the repository's atomic update. */
    @Column(insertable = false, updatable = false)
    private long hits;

    /** The last record id handed out in this sandbox; only the counter queries change it. */
    @Column(name = "next_id", insertable = false, updatable = false)
    private long nextId;
}
