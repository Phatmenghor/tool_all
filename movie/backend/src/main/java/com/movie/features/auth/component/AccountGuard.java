package com.movie.features.auth.component;

import com.movie.exception.ApiException;
import com.movie.features.auth.repository.AccountRepository;
import com.movie.features.auth.repository.RoleRepository;
import com.movie.security.Security;
import com.movie.shared.constant.StaffRoles;
import com.movie.shared.enums.EntityStatus;

import lombok.RequiredArgsConstructor;

import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.UUID;

/**
 * Account look-ups and the safety rules for administrator accounts: the administrator role is
 * locked while accounts or roles change, and the last active administrator can never be removed.
 */
@Component
@RequiredArgsConstructor
public class AccountGuard {
    private static final String USER_NOT_FOUND = "User not found";

    private final AccountRepository accounts;
    private final RoleRepository roles;

    /** Account row by internal id, or 404. */
    public Map<String, Object> requireUser(long id) {
        var user = accounts.get(id);
        if (user == null) throw ApiException.notFound(USER_NOT_FOUND);
        return user;
    }

    /** Takes the row lock for the account, then returns its row, or 404. */
    public Map<String, Object> requireLockedUser(long id) {
        accounts.lockAccount(id).orElseThrow(() -> ApiException.notFound(USER_NOT_FOUND));
        return requireUser(id);
    }

    /** Internal id for a public UUID, or 404. */
    public long resolve(UUID publicId) {
        Long numeric = accounts.legacyId(publicId);
        if (numeric == null) throw ApiException.notFound(USER_NOT_FOUND);
        return numeric;
    }

    /** Serialises administrator changes and re-checks that the caller is an active admin. */
    public void lockAdministration() {
        roles.lockAdminRole().orElseThrow();

        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null
                && authentication.getPrincipal() instanceof Security.Principal principal) {
            var user = accounts.get(principal.getUserId());
            if (user == null
                    || !EntityStatus.ACTIVE.name().equals(user.get("status"))
                    || !StaffRoles.ADMIN.equals(user.get("role"))) {
                throw ApiException.forbidden("Access denied");
            }
        }
    }

    /** Blocks a change that would leave the system without an active administrator. */
    public void checkAdminChange(
            Security.Principal actor,
            long id,
            Map<String, Object> current,
            String role,
            EntityStatus status) {
        boolean staysActiveAdmin = status.isActive() && StaffRoles.ADMIN.equals(role);
        if (!StaffRoles.ADMIN.equals(current.get("role")) || staysActiveAdmin) return;

        if (actor.getUserId() == id) {
            throw ApiException.badRequest("Your account must remain an active administrator");
        }
        boolean wasActive = EntityStatus.ACTIVE.name().equals(current.get("status"));
        if (wasActive && accounts.countActiveAdmins() <= 1) {
            throw ApiException.badRequest("At least one administrator must remain active");
        }
    }
}
