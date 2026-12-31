package com.shadowtools.security.jwt;

import com.shadowtools.features.identity.auth.repository.AuthSessionRepository;
import com.shadowtools.security.CustomUserDetails;
import com.shadowtools.security.CustomUserDetailsService;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.constants.AuthConstants;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.UUID;

/**
 * Bearer-token filter. Differences from the E_MENU reference (which its own analysis flags): the
 * resolved user lives in the SecurityContext principal (no per-call DB lookups in SecurityUtils)
 * and MDC keys are always cleared in {@code finally}; no ThreadLocal is used.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class JWTAuthenticationFilter extends OncePerRequestFilter {

    private final JWTGenerator jwtGenerator;
    private final CustomUserDetailsService userDetailsService;
    private final AuthSessionRepository sessions;
    private final SecurityUtils securityUtils;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        try {
            String token = securityUtils.extractBearerToken(
                    request.getHeader(AuthConstants.AUTHORIZATION_HEADER));
            if (StringUtils.hasText(token)) {
                authenticate(request, token);
            }
        } catch (Exception e) {
            log.warn("Cannot set user authentication: {}", e.getClass().getSimpleName());
            SecurityContextHolder.clearContext();
        }
        try {
            filterChain.doFilter(request, response);
        } finally {
            MDC.remove("userId");
        }
    }

    private void authenticate(HttpServletRequest request, String token) {
        Claims claims = jwtGenerator.parseClaimsQuietly(token).orElse(null);
        if (claims == null || !JWTGenerator.TYPE_ACCESS.equals(claims.get("type", String.class))) {
            return;
        }
        String userId = claims.get("userId", String.class);
        String session = claims.get(JWTGenerator.CLAIM_SESSION_ID, String.class);
        if (session == null) {
            return; // Legacy JWTs cannot identify a revocable session.
        }
        UUID accountId = UUID.fromString(userId);
        UUID sessionId = UUID.fromString(session);
        if (!sessions.isActive(accountId, sessionId)) {
            return;
        }
        CustomUserDetails details = userDetailsService.loadUserById(accountId);
        if (!details.isEnabled() || !details.isAccountNonLocked()) {
            return;
        }
        var auth = new UsernamePasswordAuthenticationToken(details, sessionId, details.getAuthorities());
        auth.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
        SecurityContextHolder.getContext().setAuthentication(auth);
        MDC.put("userId", userId);
    }

}
