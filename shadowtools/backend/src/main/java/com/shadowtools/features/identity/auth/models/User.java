package com.shadowtools.features.identity.auth.models;

import java.util.Locale;
import com.shadowtools.enums.AuthProvider;
import com.shadowtools.enums.Status;
import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** Persistent account identity, credentials and profile. */
@Entity
@Table(
        name = "users",
        uniqueConstraints = @UniqueConstraint(name = "uk_users_email", columnNames = "email"),
        indexes = {
            @Index(name = "idx_users_role", columnList = "role"),
            @Index(name = "idx_users_status", columnList = "status")
        })
@Getter
@Setter
@NoArgsConstructor
@ToString(exclude = "password")
public class User extends BaseUUIDEntity {

    @Column(name = "email", nullable = false, length = 255)
    private String email;

    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    @Column(name = "password", nullable = false)
    private String password;

    @Column(name = "role", nullable = false, length = 50)
    private String role;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private Status status = Status.ACTIVE;

    @Column(name = "avatar_url", length = 1000)
    private String avatarUrl;

    @Column(name = "phone_number", length = 30)
    private String phoneNumber;

    @Column(name = "location", length = 120)
    private String location;

    @Column(name = "website", length = 255)
    private String website;

    @Column(name = "job_title", length = 120)
    private String jobTitle;

    @Column(name = "birth_date")
    private LocalDate birthDate;

    @Column(name = "description", length = 500)
    private String description;

    @Column(name = "cover_url", length = 1000)
    private String coverUrl;

    @Column(name = "last_login_at")
    private LocalDateTime lastLoginAt;

    /** Google account id ("sub" claim) once the user signed in with Google; unique when set. */
    @Column(name = "google_sub", length = 255)
    private String googleSub;

    /** LOCAL (email + password), GOOGLE (Google only) or BOTH. */
    @Enumerated(EnumType.STRING)
    @Column(name = "auth_provider", nullable = false, length = 20)
    private AuthProvider authProvider = AuthProvider.LOCAL;

    @Column(name = "email_verified", nullable = false)
    private boolean emailVerified = false;

    /**
     * False for accounts created through Google that never set a password (the stored hash is
     * random and unguessable).
     */
    @Column(name = "has_password", nullable = false)
    private boolean hasPassword = true;

    /** Recomputes authProvider from googleSub / hasPassword. */
    public void refreshAuthProvider() {
        this.authProvider =
                googleSub != null
                        ? (hasPassword ? AuthProvider.BOTH : AuthProvider.GOOGLE)
                        : AuthProvider.LOCAL;
    }
    /** The stored and compared form of an address: trimmed and lower-cased in any locale. */
    public static String normalizeEmail(String email) {
        return email == null ? null : email.trim().toLowerCase(Locale.ROOT);
    }

    public void setEmail(String email) {
        this.email = normalizeEmail(email);
    }

}
