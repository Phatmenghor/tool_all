package com.shadowtools.features.identity.auth.component;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.identity.auth.repository.RoleRepository;
import com.shadowtools.shared.constants.Access;
import lombok.RequiredArgsConstructor;
import lombok.Value;
import org.mapstruct.Named;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Cached read access to dynamic roles. Cache is cleared whenever a role changes. */
@Component
@RequiredArgsConstructor
public class RoleRegistry {

    @Value
    private static class Snapshot {
        String code;
        String name;
    }

    private final RoleRepository roleRepository;
    private final Map<String, Snapshot> cache = new ConcurrentHashMap<>();

    private Snapshot snapshot(String code) {
        if (code == null) return null;
        return cache.computeIfAbsent(
                code.toUpperCase(),
                c ->
                        roleRepository
                                .findByCodeIgnoreCaseAndIsDeletedFalse(c)
                                .map(r -> new Snapshot(r.getCode(), r.getName()))
                                .orElse(null));
    }

    /** Clears cached role information after role changes. */
    public void evict() {
        cache.clear();
    }

    /**
     * Validates a role code and returns its canonical (stored) form. (@Named so MapStruct never
     * auto-applies it.)
     */
    @Named("requireRole")
    @Transactional
    public String require(String code) {
        // Serialize assignment with role retirement until the caller's user write commits.
        return roleRepository.findLockedByCodeIgnoreCaseAndIsDeletedFalse(code)
                .orElseThrow(() -> BusinessException.badRequest(
                        "Unknown role: " + code, "ROLE_NOT_FOUND", null))
                .getCode();
    }

    /** Role given to new public registrations. */
    public String defaultRoleCode() {
        return Access.CUSTOMER_ROLE;
    }

    /** Resolves whether the assigned role grants administrator access. */
    @Named("adminAccessOf")
    @Transactional(readOnly = true)
    public boolean adminAccessOf(String code) {
        Snapshot s = snapshot(code);
        return s != null && !Access.CUSTOMER_ROLE.equalsIgnoreCase(s.getCode());
    }

    /** Resolves the display name of the assigned role. */
    @Named("roleNameOf")
    @Transactional(readOnly = true)
    public String roleNameOf(String code) {
        Snapshot s = snapshot(code);
        return s == null ? code : s.getName();
    }

    /** Translates the assigned role into Spring Security authorities. */
    @Transactional(readOnly = true)
    public Collection<GrantedAuthority> authoritiesOf(String code) {
        List<GrantedAuthority> list = new ArrayList<>();
        list.add(new SimpleGrantedAuthority("ROLE_" + code));
        if (adminAccessOf(code)) list.add(new SimpleGrantedAuthority(Access.ADMIN_AUTHORITY));
        return list;
    }
}
