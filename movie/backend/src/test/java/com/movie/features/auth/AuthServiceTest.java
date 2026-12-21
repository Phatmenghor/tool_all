package com.movie.features.auth;

import com.movie.exception.ApiException;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.features.auth.dto.request.Credentials;
import com.movie.features.auth.mapper.UserMapper;
import com.movie.features.auth.mapper.UserResponseAssembler;
import com.movie.features.auth.models.RefreshToken;
import com.movie.features.auth.repository.AccountRepository;
import com.movie.features.auth.repository.AuthSessionRepository.SessionState;
import com.movie.features.auth.repository.RefreshTokenRepository;
import com.movie.features.auth.service.impl.AuthServiceImpl;
import com.movie.security.Security;
import com.movie.support.Props;
import com.movie.support.Accounts;
import com.movie.support.Fake;
import com.movie.support.Jwt;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Login, refresh-token rotation and reuse detection, logout and session clean-up. */
class AuthServiceTest {
    private final Accounts accounts = new Accounts();
    private final Map<String, RefreshToken> tokens = new HashMap<>();
    private AuthServiceImpl service;
    private long adminId;

    @BeforeEach
    void setUp() {
        adminId = accounts.add("admin@movie.local", "secret1", "ADMIN", true);
        accounts.add("off@movie.local", "secret1", "EDITOR", false);
        var repository = accounts.repository();
        service = newService(repository);
    }

    private AuthServiceImpl newService(AccountRepository repository) {
        var tokenRepository =
                Fake.of(RefreshTokenRepository.class)
                        .on(
                                "save",
                                args -> {
                                    var t = (RefreshToken) args[0];
                                    tokens.put(t.getTokenHash(), t);
                                    return t;
                                })
                        .on("findByTokenHash", args -> Optional.ofNullable(tokens.get(args[0])))
                        .build();
        // lockRefreshOwner needs the token table, so wrap the accounts fake.
        var owner =
                Fake.of(AccountRepository.class)
                        .on(
                                "lockRefreshOwner",
                                args ->
                                        tokens.containsKey(args[0])
                                                ? Optional.of(adminId)
                                                : Optional.empty())
                        .on("get", args -> repository.get((Long) args[0]))
                        .on("lockByEmail", args -> repository.lockByEmail((String) args[0]))
                        .on(
                                "recordLogin",
                                args -> {
                                    repository.recordLogin((Long) args[0]);
                                    return null;
                                })
                        .build();
        return new AuthServiceImpl(
                accounts.sessionRepository(),
                tokenRepository,
                owner,
                Jwt.generator(),
                new UserResponseAssembler(new ObjectMapper(), Mappers.getMapper(UserMapper.class)),
                Accounts.ENCODER,
                Props.session(600_000));
    }

    private static Credentials credentials(String email, String password) {
        return new Credentials(email, password);
    }

    @Test
    void loginIssuesAnAccessTokenAndARefreshToken() {
        var issued =
                service.login(credentials("Admin@Movie.local", "secret1"), Optional.empty())
                        .orElseThrow();

        assertEquals("Bearer", issued.getResponse().getTokenType());
        assertEquals(300, issued.getResponse().getExpiresIn());
        assertEquals("admin@movie.local", issued.getResponse().getUser().getEmail());
        assertTrue(issued.getResponse().getUser().isAdminAccess());
        assertEquals(43, issued.getRefreshToken().length());
        assertTrue(issued.getMaxAgeSeconds() > 590 && issued.getMaxAgeSeconds() <= 600);
        assertTrue(
                Jwt.generator()
                        .parseClaimsQuietly(issued.getResponse().getAccessToken())
                        .isPresent());
        assertTrue(accounts.events.contains("login:" + adminId));
        assertEquals(1, accounts.sessions.size());
        assertFalse(tokens.containsKey(issued.getRefreshToken()), "only the hash is stored");
    }

    @Test
    void loginRevokesThePreviousRefreshToken() {
        service.login(credentials("admin@movie.local", "secret1"), Optional.of("B".repeat(43)));

        assertTrue(accounts.events.contains("revokeByToken"));
    }

    @Test
    void loginFailuresAllLookTheSame() {
        for (var attempt :
                new Credentials[] {
                    credentials("admin@movie.local", "wrong-pass"),
                    credentials("nobody@movie.local", "secret1"),
                    credentials("not-an-email", "secret1"),
                    credentials(null, "secret1"),
                    credentials("admin@movie.local", "abc"),
                    credentials("admin@movie.local", null)
                }) {
            assertTrue(service.login(attempt, Optional.empty()).isEmpty(), String.valueOf(attempt));
        }
        assertTrue(accounts.sessions.isEmpty());
    }

    @Test
    void refreshRotatesTheTokenAndKeepsTheSession() {
        var first =
                service.login(credentials("admin@movie.local", "secret1"), Optional.empty())
                        .orElseThrow();

        var second = service.refresh(first.getRefreshToken()).orElseThrow();

        assertNotEquals(first.getRefreshToken(), second.getRefreshToken());
        assertEquals(1, accounts.sessions.size());
        assertEquals(2, tokens.size());
    }

    @Test
    void reusingAConsumedRefreshTokenRevokesTheSession() {
        var first =
                service.login(credentials("admin@movie.local", "secret1"), Optional.empty())
                        .orElseThrow();
        service.refresh(first.getRefreshToken()).orElseThrow();

        assertTrue(service.refresh(first.getRefreshToken()).isEmpty());

        assertTrue(accounts.events.stream().anyMatch(e -> e.startsWith("revoke:")));
    }

    @Test
    void refreshRejectsBadMissingRevokedExpiredAndDisabledCases() {
        assertTrue(service.refresh(null).isEmpty());
        assertTrue(service.refresh("short").isEmpty());
        assertTrue(service.refresh("C".repeat(43)).isEmpty());

        var issued =
                service.login(credentials("admin@movie.local", "secret1"), Optional.empty())
                        .orElseThrow();
        var session = accounts.sessions.values().iterator().next();
        accounts.sessions.put(
                session.getId(),
                new SessionState(session.getId(), session.getExpiresAt(), Instant.now()));
        assertTrue(service.refresh(issued.getRefreshToken()).isEmpty(), "revoked");

        accounts.sessions.put(
                session.getId(),
                new SessionState(session.getId(), Instant.now().minusSeconds(5), null));
        assertTrue(service.refresh(issued.getRefreshToken()).isEmpty(), "expired");

        accounts.sessions.put(
                session.getId(),
                new SessionState(session.getId(), Instant.now().plusSeconds(60), null));
        accounts.rows.get(adminId).put("status", "INACTIVE");
        assertTrue(service.refresh(issued.getRefreshToken()).isEmpty(), "disabled");
    }

    @Test
    void logoutRevokesTheTokenAndTheCurrentSession() {
        var session = UUID.randomUUID();
        accounts.sessions.put(
                session, new SessionState(session, Instant.now().plusSeconds(60), null));

        service.logout(
                Optional.of("D".repeat(43)), Optional.of(new Security.Principal(adminId, session)));
        service.logout(Optional.empty(), Optional.empty());
        service.logout(Optional.of("bad token"), Optional.empty());

        assertEquals(1, accounts.events.stream().filter("revokeByToken"::equals).count());
        assertTrue(accounts.events.contains("revoke:" + session));
    }

    @Test
    void randomTokensAreUnique43CharUrlSafeStrings() {
        var a = service.randomToken();
        assertTrue(a.matches("[A-Za-z0-9_-]{43}"));
        assertNotEquals(a, service.randomToken());
    }

    @Test
    void revokeOtherAndPruneDelegateToTheRepository() {
        service.revokeOther(adminId, null);
        service.pruneExpiredSessions();

        assertTrue(accounts.events.contains("revokeOther:" + adminId + ":null"));
        assertTrue(accounts.events.contains("prune"));
    }

    @Test
    void lockedAndInactiveAccountsGetADistinctForbiddenAfterTheCorrectPassword() {
        long locked = accounts.add("locked@movie.local", "secret1", "EDITOR", true);
        accounts.rows.get(locked).put("status", "LOCKED");

        var lockedError =
                assertThrows(
                        ApiException.class,
                        () ->
                                service.login(
                                        credentials("locked@movie.local", "secret1"),
                                        Optional.empty()));
        assertEquals(403, lockedError.getStatusCode().value());
        assertEquals("ACCOUNT_LOCKED", lockedError.code());

        var inactiveError =
                assertThrows(
                        ApiException.class,
                        () ->
                                service.login(
                                        credentials("off@movie.local", "secret1"),
                                        Optional.empty()));
        assertEquals("ACCOUNT_INACTIVE", inactiveError.code());

        // A wrong password never reveals the account state.
        assertTrue(
                service.login(credentials("locked@movie.local", "wrong-pass"), Optional.empty())
                        .isEmpty());
        assertTrue(accounts.sessions.isEmpty());
    }
}
