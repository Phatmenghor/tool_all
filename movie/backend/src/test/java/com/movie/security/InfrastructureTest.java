package com.movie.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.movie.config.AdminProperties;
import com.movie.config.ApplicationConfig;
import com.movie.config.OpenApiConfig;
import com.movie.features.auth.repository.AccountRepository;
import com.movie.features.masterdata.models.Category;
import com.movie.shared.aop.ApiLoggingAspect;
import com.movie.shared.aop.LogSanitizer;
import com.movie.shared.domain.StringTrimEntityListener;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.dto.ErrorDetails;
import com.movie.support.Fake;
import com.movie.support.Jwt;
import com.movie.support.Props;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

import jakarta.validation.Validation;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;
import org.springframework.data.domain.AuditorAware;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Rate limiter, token generator, admin seed, auditing, API docs config and the API log aspect. */
class InfrastructureTest {
    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    // ----- login limiter -----

    // ----- JWT generator -----

    @Test
    void sessionConfigurationRefusesMissingOrShortSecrets() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            for (String secret : new String[] {null, "", "short"}) {
                var properties = Props.session(600_000);
                properties.setSecret(secret);
                assertFalse(
                        factory.getValidator().validate(properties).isEmpty(),
                        String.valueOf(secret));
            }
            assertTrue(factory.getValidator().validate(Props.session(600_000)).isEmpty());
        }
    }

    @Test
    void generatorExposesTheLifetimeInSeconds() {
        assertEquals(300, Jwt.generator().getAccessTokenTtlSeconds());
    }

    @Test
    void parseClaimsQuietlyOnlyAcceptsOurSignedTokens() {
        var generator = Jwt.generator();
        var good =
                generator.generateAccessToken("1", "a@b.co", "ADMIN", UUID.randomUUID().toString());
        var key = Keys.hmacShaKeyFor(Jwt.SECRET.getBytes(StandardCharsets.UTF_8));
        var otherIssuer =
                Jwts.builder()
                        .issuer("someone")
                        .expiration(new Date(System.currentTimeMillis() + 60000))
                        .signWith(key)
                        .compact();

        assertEquals("a@b.co", generator.parseClaimsQuietly(good).orElseThrow().getSubject());
        assertTrue(generator.parseClaimsQuietly(otherIssuer).isEmpty());
        assertTrue(generator.parseClaimsQuietly("").isEmpty());
        assertTrue(generator.parseClaimsQuietly("a.b.c").isEmpty());
        assertTrue(generator.parseClaimsQuietly(good + "x").isEmpty());
    }

    private static AdminProperties admin(String email, String password) {
        var admin = new AdminProperties();
        admin.setEmail(email);
        admin.setPassword(password);
        return admin;
    }

    // ----- admin seed -----

    @Test
    void adminSeedCreatesTheConfiguredAdministrator() throws Exception {
        var seeded = new ArrayList<String>();
        var accounts =
                Fake.of(AccountRepository.class)
                        .on(
                                "seedAdmin",
                                args ->
                                        seeded.add(
                                                args[0]
                                                        + "|"
                                                        + (((String) args[1]).startsWith("$2")
                                                                ? "hashed"
                                                                : "plain")))
                        .build();
        var security = new Security();

        security.seedAdmin(
                        accounts,
                        security.passwordEncoder(Props.security()),
                        admin(" Admin@Movie.Local ", "secret1"))
                .run(null);

        assertEquals(List.of("admin@movie.local|hashed"), seeded);
    }

    @Test
    void adminSeedRejectsWeakCredentials() {
        var security = new Security();
        var accounts = Fake.of(AccountRepository.class).build();

        assertThrows(
                IllegalArgumentException.class,
                () ->
                        security.seedAdmin(
                                        accounts,
                                        security.passwordEncoder(Props.security()),
                                        admin("admin@movie.local", "abc"))
                                .run(null));
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        security.seedAdmin(
                                        accounts,
                                        security.passwordEncoder(Props.security()),
                                        admin("nope", "secret1"))
                                .run(null));
    }

    @Test
    void emailValidation() {
        assertTrue(Security.validEmail("a@b.co"));
        for (String bad :
                new String[] {null, "", "a@b", "a b@c.de", "@b.co", "a".repeat(250) + "@b.co"}) {
            assertFalse(Security.validEmail(bad), String.valueOf(bad));
        }
    }

    // ----- configuration -----

    @Test
    void auditorIsTheSignedInUserNameOrEmpty() {
        AuditorAware<String> auditor =
                ReflectionTestUtils.invokeMethod(new ApplicationConfig(), "auditorProvider");
        assertTrue(auditor.getCurrentAuditor().isEmpty());

        SecurityContextHolder.getContext()
                .setAuthentication(
                        new AnonymousAuthenticationToken(
                                "k",
                                "anonymousUser",
                                AuthorityUtils.createAuthorityList("ROLE_ANONYMOUS")));
        assertTrue(auditor.getCurrentAuditor().isEmpty());

        SecurityContextHolder.getContext()
                .setAuthentication(
                        new UsernamePasswordAuthenticationToken(
                                new Security.Principal(42, UUID.randomUUID()), null, List.of()));
        assertEquals("42", auditor.getCurrentAuditor().orElseThrow());
    }

    @Test
    void openApiDeclaresBearerAuthentication() {
        var api = new OpenApiConfig().customOpenAPI();

        assertEquals("ShadowMovies API", api.getInfo().getTitle());
        assertEquals(
                "bearer", api.getComponents().getSecuritySchemes().get("bearerAuth").getScheme());
    }

    @Test
    void propertyDefaults() {
        assertEquals(
                "http://localhost:8390",
                Props.media("http://localhost:8390", "k").getMiddlewareUrl());
    }

    // ----- API log aspect -----

    @RestController
    static class Target {
        String ok() {
            return "ok";
        }

        ApiResponse<String> failed() {
            return ApiResponse.failure("no", "x");
        }

        ResponseEntity<String> entity() {
            return ResponseEntity.status(201).body("x");
        }

        void boom() {
            throw new IllegalStateException("secret detail");
        }
    }

    @Test
    void aspectPassesResultsAndExceptionsThroughUnchanged() {
        var factory = new AspectJProxyFactory(new Target());
        factory.setProxyTargetClass(true);
        factory.addAspect(new ApiLoggingAspect(new LogSanitizer(Props.logging())));
        var target = (Target) factory.getProxy();

        assertEquals("ok", target.ok());
        assertFalse(target.failed().isSuccess());
        assertEquals(201, target.entity().getStatusCode().value());
        assertEquals(
                "secret detail",
                assertThrows(IllegalStateException.class, target::boom).getMessage());
    }

    // ----- shared model -----

    @Test
    void softDeleteRecordsWhoAndWhen() {
        var category = new Category();
        category.softDelete();
        assertTrue(category.getIsDeleted());
        assertNull(category.getDeletedBy());
        assertTrue(category.getDeletedAt() != null);

        SecurityContextHolder.getContext()
                .setAuthentication(
                        new UsernamePasswordAuthenticationToken(
                                new Security.Principal(7, UUID.randomUUID()), null, List.of()));
        var other = new Category();
        other.softDelete();
        assertEquals("7", other.getDeletedBy());
        other.softDelete("admin");
        assertEquals("admin", other.getDeletedBy());
    }

    @Test
    void entityListenerTrimsStringsAndClearsBlanks() {
        var category = new Category();
        category.setName("  Action  ");
        category.setDescription("   ");
        category.setNameKm(null);

        new StringTrimEntityListener().trimStringFields(category);
        new StringTrimEntityListener().trimStringFields(null);

        assertEquals("Action", category.getName());
        assertNull(category.getDescription());
        assertNull(category.getNameKm());
    }

    @Test
    void responseEnvelopes() {
        var success = ApiResponse.success("done", 5);
        assertTrue(success.isSuccess());
        assertEquals(5, success.getData());
        assertNull(ApiResponse.success("done").getData());
        var failure = ApiResponse.failure("bad", new ErrorDetails("CONFLICT"));
        assertFalse(failure.isSuccess());
        assertEquals(Map.of(), failure.getData().getFields());
        assertSame(failure.getData().getErrorCode(), "CONFLICT");
    }
}
