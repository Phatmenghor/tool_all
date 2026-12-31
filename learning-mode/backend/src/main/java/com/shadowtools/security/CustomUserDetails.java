package com.shadowtools.security;

import com.shadowtools.enums.Status;
import com.shadowtools.features.identity.auth.models.User;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;

/** Principal carrying the already-loaded {@link User} so services never re-query it. */
public class CustomUserDetails implements UserDetails {
    private static final long serialVersionUID = 1L;


    @Getter private final User user;
    private final Collection<? extends GrantedAuthority> authorities;

    public CustomUserDetails(User user, Collection<? extends GrantedAuthority> authorities) {
        this.user = user;
        this.authorities = authorities;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return user.getPassword();
    }

    @Override
    public String getUsername() {
        return user.getEmail();
    }

    @Override
    public boolean isAccountNonLocked() {
        return user.getStatus() != Status.INACTIVE;
    }

    @Override
    public boolean isEnabled() {
        return !Boolean.TRUE.equals(user.getIsDeleted()) && user.getStatus() == Status.ACTIVE;
    }
}
