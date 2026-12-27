package com.shadowtools.security;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.constants.AuthConstants;
import java.util.Optional;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/** The one place services read the signed-in user and bearer token details (no DB query). */
@Component
public class SecurityUtils {

    /**
     * Authenticated user or a 401 {@link BusinessException}. No DB access: user is the principal.
     */
    public User getCurrentUser() {
        return getCurrentUserOptional()
                .orElseThrow(() -> BusinessException.unauthorized("User not authenticated"));
    }

    /** Empty for anonymous callers - used by public endpoints that personalise when logged in. */
    public Optional<User> getCurrentUserOptional() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null
                && auth.isAuthenticated()
                && auth.getPrincipal() instanceof CustomUserDetails d) {
            return Optional.of(d.getUser());
        }
        return Optional.empty();
    }

    /** Id of the signed-in user, or a 401. */
    public UUID currentUserId() {
        return getCurrentUser().getId();
    }

    /** Database session identifier from the authenticated access token. */
    public UUID currentSessionId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getCredentials() instanceof UUID id) {
            return id;
        }
        throw BusinessException.unauthorized("User not authenticated");
    }

    /** Email of the signed-in user, or a 401 - used as the actor in soft deletes. */
    public String currentEmail() {
        return getCurrentUser().getEmail();
    }

    /** Full name of the signed-in user, or a 401. */
    public String currentFullName() {
        return getCurrentUser().getFullName();
    }

    /** Role code of the signed-in user, or a 401. */
    public String currentRole() {
        return getCurrentUser().getRole();
    }

    /** Whether the current caller holds administrator console access. */
    public boolean isAdmin() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null
                && auth.isAuthenticated()
                && auth.getAuthorities().stream()
                        .anyMatch(a -> Access.ADMIN_AUTHORITY.equals(a.getAuthority()));
    }

    /** Email of the signed-in user, or "system" for background work and anonymous calls. */
    public String currentActor() {
        return getCurrentUserOptional().map(User::getEmail).orElse("system");
    }

    /** Extracts the raw JWT from a Bearer Authorization header, or returns null when absent. */
    public String extractBearerToken(String authorizationHeader) {
        if (authorizationHeader == null
                || !authorizationHeader.startsWith(AuthConstants.BEARER_PREFIX)) {
            return null;
        }
        String token = authorizationHeader.substring(AuthConstants.BEARER_PREFIX.length()).trim();
        return token.isEmpty() ? null : token;
    }
}
