package com.shadowtools.features.catalog.shortlink.models;

import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** One anonymous short link. Stores no visitor data (no IP address, no user agent). */
@Entity
@Table(name = "short_links")
@Getter
@Setter
@NoArgsConstructor
public class ShortLink extends BaseUUIDEntity {

    @Column(name = "code", nullable = false, length = 32, updatable = false)
    private String code;

    @Column(name = "target_url", nullable = false, length = 2048)
    private String targetUrl;

    /** Password encoder hash; null when the link is open. */
    @Column(name = "password_hash", length = 100)
    private String passwordHash;

    /** UTC; null means the link never expires. */
    @Column(name = "expires_at")
    private LocalDateTime expiresAt;

    @Column(name = "click_count", nullable = false)
    private long clickCount;

    /** SHA-256 (hex) of the one-time manage token. */
    @Column(name = "manage_token_hash", nullable = false, length = 64)
    private String manageTokenHash;
}
