package com.shadowtools.security;

import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.auth.component.RoleCatalog;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/** Loads application users for Spring Security authentication. */
@Service
@RequiredArgsConstructor
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;
    private final RoleCatalog roleCatalog;

    @Override
    @Transactional(readOnly = true)
    public CustomUserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        return userRepository
                .findByEmailIgnoreCaseAndIsDeletedFalse(email)
                .map(u -> new CustomUserDetails(u, roleCatalog.authoritiesOf(u.getRole())))
                .orElseThrow(() -> new UsernameNotFoundException("User not found: " + email));
    }

    /** Loads a non-deleted account for JWT authentication. */
    @Transactional(readOnly = true)
    public CustomUserDetails loadUserById(UUID id) throws UsernameNotFoundException {
        return userRepository
                .findByIdAndIsDeletedFalse(id)
                .map(u -> new CustomUserDetails(u, roleCatalog.authoritiesOf(u.getRole())))
                .orElseThrow(() -> new UsernameNotFoundException("User not found: " + id));
    }
}
