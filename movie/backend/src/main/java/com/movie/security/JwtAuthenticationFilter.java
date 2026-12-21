package com.movie.security;

import static com.movie.shared.constant.AuthHttp.BEARER_PREFIX;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.exception.Errors;
import com.movie.features.auth.repository.AuthSessionRepository;
import com.movie.security.jwt.JWTGenerator;

import io.jsonwebtoken.Claims;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

/**
 * Authenticates a Bearer access token: the signature must be valid, the token must be an access
 * token and its session must still be active. The role comes from the session, not the token.
 */
@Slf4j
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private static final String ROLE_PREFIX = "ROLE_";

    private final AuthSessionRepository sessions;
    private final JWTGenerator jwt;
    private final ObjectMapper mapper;
    private final Errors errors;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        var authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (authorization != null && authorization.startsWith(BEARER_PREFIX)) {
            try {
                jwt.parseClaimsQuietly(authorization.substring(BEARER_PREFIX.length()))
                        .ifPresent(this::authenticate);
            } catch (DataAccessException error) {
                SecurityContextHolder.clearContext();
                log.warn(
                        "Unable to check the active session ({})",
                        error.getClass().getSimpleName());
                errors.write(
                        mapper,
                        response,
                        HttpStatus.SERVICE_UNAVAILABLE,
                        new ServletWebRequest(request));
                return;
            }
        }
        chain.doFilter(request, response);
    }

    private void authenticate(Claims claims) {
        if (!JWTGenerator.TYPE_ACCESS.equals(claims.get("type", String.class))) return;
        try {
            long userId = Long.parseLong(claims.get("userId", String.class));
            UUID session = UUID.fromString(claims.get("sid", String.class));
            sessions.activeRole(session, userId)
                    .ifPresent(
                            role ->
                                    SecurityContextHolder.getContext()
                                            .setAuthentication(
                                                    new UsernamePasswordAuthenticationToken(
                                                            new Security.Principal(userId, session),
                                                            null,
                                                            List.of(
                                                                    new SimpleGrantedAuthority(
                                                                            ROLE_PREFIX + role)))));
        } catch (IllegalArgumentException malformedClaims) {
            SecurityContextHolder.clearContext();
        }
    }
}
