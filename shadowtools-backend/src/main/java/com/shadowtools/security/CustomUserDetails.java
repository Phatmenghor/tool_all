package com.shadowtools.security;

import com.shadowtools.enums.common.Status;
import com.shadowtools.features.auth.models.User;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

/** Principal carrying the already-loaded {@link User} so services never re-query it. */
public class CustomUserDetails implements UserDetails {

    @Getter
    private final User user;

    public CustomUserDetails(User user) { this.user = user; }

    @Override public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority(user.getRole().authority()));
    }
    @Override public String getPassword() { return user.getPassword(); }
    @Override public String getUsername() { return user.getEmail(); }
    @Override public boolean isAccountNonLocked() { return user.getStatus() != Status.INACTIVE; }
    @Override public boolean isEnabled() { return !Boolean.TRUE.equals(user.getIsDeleted()) && user.getStatus() == Status.ACTIVE; }
}
