package com.movie.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.config.AdminProperties;
import com.movie.config.SecurityProperties;
import com.movie.exception.Errors;
import com.movie.features.auth.repository.AccountRepository;
import com.movie.features.auth.repository.AuthSessionRepository;
import com.movie.security.jwt.JWTGenerator;
import com.movie.shared.component.ApiCacheControlFilter;
import com.movie.support.Fake;
import com.movie.support.Jwt;
import com.movie.support.Mvc;
import com.movie.support.Props;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

import jakarta.servlet.Filter;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.context.support.PropertySourcesPlaceholderConfigurer;
import org.springframework.core.env.MapPropertySource;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

/** The real filter chain: public reads, authenticated routes and the token checks. */
class SecurityChainTest {
    private static final UUID SESSION = UUID.randomUUID();
    private static final AtomicReference<Optional<String>> ROLE = new AtomicReference<>();
    private static final AtomicReference<RuntimeException> FAILURE = new AtomicReference<>();

    private final JWTGenerator jwt = Jwt.generator();
    private AnnotationConfigWebApplicationContext context;
    private MockMvc mvc;

    @RestController
    static class Probe {
        @RequestMapping("/**")
        String any() {
            return "ok";
        }
    }

    @Configuration
    @EnableWebSecurity
    @EnableWebMvc
    @Import({Security.class, Probe.class})
    static class Config {
        @Bean
        static PropertySourcesPlaceholderConfigurer placeholders() {
            return new PropertySourcesPlaceholderConfigurer();
        }

        @Bean
        AccountRepository accounts() {
            return Fake.of(AccountRepository.class).build();
        }

        @Bean
        AuthSessionRepository sessions() {
            return new AuthSessionRepository(null) {
                @Override
                public Optional<String> activeRole(UUID session, long id) {
                    if (FAILURE.get() != null) throw FAILURE.get();
                    return ROLE.get();
                }
            };
        }

        @Bean
        JWTGenerator jwt() {
            return Jwt.generator();
        }

        @Bean
        ObjectMapper mapper() {
            return new ObjectMapper().findAndRegisterModules();
        }

        @Bean
        SecurityProperties securityProperties() {
            return Props.security();
        }

        @Bean
        AdminProperties adminProperties() {
            var admin = new AdminProperties();
            admin.setEmail("a@b.co");
            admin.setPassword("secret1");
            return admin;
        }

        @Bean
        RedisRequestLimits limits() {
            return new RedisRequestLimits(
                    new StringRedisTemplate() {
                        @Override
                        public <T> T execute(
                                RedisScript<T> script,
                                List<String> keys,
                                Object... args) {
                            @SuppressWarnings("unchecked")
                            T result = (T) Long.valueOf(RETRY.get());
                            return result;
                        }
                    },
                    Props.security(),
                    Props.rateLimits());
        }

        @Bean
        Errors errors() {
            return new Errors();
        }
    }

    private static final AtomicLong RETRY =
            new AtomicLong();

    @BeforeEach
    void setUp() {
        RETRY.set(0);
        ROLE.set(Optional.of("ADMIN"));
        FAILURE.set(null);
        context = new AnnotationConfigWebApplicationContext();
        context.setServletContext(new MockServletContext());
        context.getEnvironment()
                .getPropertySources()
                .addFirst(
                        new MapPropertySource(
                                "test",
                                Map.of(
                                        "app.admin.email",
                                        "a@b.co",
                                        "app.admin.password",
                                        "secret1",
                                        "jwt.secret",
                                        Jwt.SECRET,
                                        "jwt.expiration",
                                        "300000")));
        context.register(Config.class);
        context.refresh();
        mvc =
                MockMvcBuilders.webAppContextSetup(context)
                        .addFilters(
                                new ApiCacheControlFilter(),
                                context.getBean("springSecurityFilterChain", Filter.class))
                        .build();
    }

    @AfterEach
    void tearDown() {
        context.close();
        Mvc.signOut();
    }

    private String bearer() {
        return "Bearer " + jwt.generateAccessToken("1", "a@b.co", "ADMIN", SESSION.toString());
    }

    private int status(
            MockHttpServletRequestBuilder request)
            throws Exception {
        return mvc.perform(request).andReturn().getResponse().getStatus();
    }

    @Test
    void publicReadsNeedNoToken() throws Exception {
        for (String path : new String[] {"/api/v1/movies/" + UUID.randomUUID(), "/actuator/health"}) {
            assertEquals(200, status(get(path)), path);
        }
        assertEquals(200, status(head("/api/v1/movies/" + UUID.randomUUID())));
    }

    @Test
    void publicWritesAreLimitedToAuthAndCatalogReads() throws Exception {
        for (String path :
                new String[] {
                    "/api/v1/auth/login",
                    "/api/v1/auth/refresh",
                    "/api/v1/auth/logout",
                    "/api/v1/movies/all",
                    "/api/v1/movies/home",
                    "/api/v1/categories/all",
                    "/api/v1/movie-types/all",
                    "/api/v1/groups/all"
                }) {
            assertEquals(200, status(post(path)), path);
        }
        assertEquals(401, status(post("/api/v1/movies")));
        assertEquals(401, status(get("/api/v1/auth/login")));
    }

    @Test
    void protectedAreasRejectAnonymousCallersWithTheErrorEnvelope() throws Exception {
        for (String path :
                new String[] {
                    "/api/v1/admin/users",
                    "/api/v1/admin/providers",
                    "/api/v1/users/profile",
                    "/api/v1/files/upload",
                    "/api/v1/files/" + UUID.randomUUID()
                }) {
            var response = mvc.perform(get(path)).andReturn().getResponse();
            assertEquals(401, response.getStatus(), path);
            assertEquals(
                    "AUTHENTICATION_REQUIRED",
                    Mvc.body(response).path("data").path("errorCode").asText());
        }
    }

    @Test
    void aValidAccessTokenOpensProtectedAreas() throws Exception {
        for (String path :
                new String[] {
                    "/api/v1/admin/users", "/api/v1/users/profile", "/api/v1/files/upload"
                }) {
            assertEquals(200, status(get(path).header("Authorization", bearer())), path);
        }
    }

    @Test
    void redisRejectionUsesTheApiEnvelopeAndRetryAfter() throws Exception {
        RETRY.set(17);
        var response = mvc.perform(post("/api/v1/movies/all")).andReturn().getResponse();
        assertEquals(429, response.getStatus());
        assertEquals("17", response.getHeader("Retry-After"));
        assertEquals("no-store", response.getHeader("Cache-Control"));
        assertEquals("RATE_LIMITED", Mvc.body(response).path("data").path("errorCode").asText());
    }

    @Test
    void signedInViewersCanUploadProfileImages() throws Exception {
        ROLE.set(Optional.of("VIEWER"));
        for (String path :
                List.of("/api/v1/files/upload", "/api/v1/files/upload/multi")) {
            assertEquals(401, status(post(path)));
            assertEquals(200, status(post(path).header("Authorization", bearer())));
        }
    }

    @Test
    void regularAccountsCannotManageUsersOrMedia() throws Exception {
        ROLE.set(Optional.of("VIEWER"));
        for (String path : List.of("/api/v1/admin/users", "/api/v1/files/upload")) {
            var response =
                    mvc.perform(get(path).header("Authorization", bearer()))
                            .andReturn()
                            .getResponse();
            assertEquals(403, response.getStatus());
            assertEquals("no-store", response.getHeader("Cache-Control"));
            assertEquals(
                    "ACCESS_DENIED", Mvc.body(response).path("data").path("errorCode").asText());
        }
    }

    @Test
    void anyBrowserOriginIsAllowed() throws Exception {
        var response =
                mvc.perform(
                                post("/api/v1/movies/all")
                                        .header("Origin", "https://any-client.example"))
                        .andReturn()
                        .getResponse();
        assertEquals(200, response.getStatus());
        assertEquals(
                "https://any-client.example", response.getHeader("Access-Control-Allow-Origin"));
        assertEquals("true", response.getHeader("Access-Control-Allow-Credentials"));
    }

    @Test
    void unknownRoutesAreDenied() throws Exception {
        assertEquals(401, status(get("/api/v1/other")));
        assertEquals(401, status(get("/api/v1/other").header("Authorization", "Bearer bad")));
    }

    @Test
    void invalidTokensAreTreatedAsAnonymous() throws Exception {
        var key = Keys.hmacShaKeyFor("z".repeat(64).getBytes(StandardCharsets.UTF_8));
        String wrongKey =
                Jwts.builder()
                        .issuer("shadowmovies")
                        .claim("type", "access")
                        .claim("userId", "1")
                        .claim("sid", SESSION.toString())
                        .signWith(key)
                        .compact();
        String expired =
                Jwt.generator(Jwt.SECRET, -10_000L)
                        .generateAccessToken("1", "a@b.co", "ADMIN", SESSION.toString());
        String refreshType =
                Jwts.builder()
                        .issuer("shadowmovies")
                        .claim("type", "refresh")
                        .claim("userId", "1")
                        .claim("sid", SESSION.toString())
                        .expiration(new Date(System.currentTimeMillis() + 60000))
                        .signWith(Keys.hmacShaKeyFor(Jwt.SECRET.getBytes(StandardCharsets.UTF_8)))
                        .compact();
        String badIds =
                Jwts.builder()
                        .issuer("shadowmovies")
                        .claim("type", "access")
                        .claim("userId", "abc")
                        .claim("sid", "nope")
                        .expiration(new Date(System.currentTimeMillis() + 60000))
                        .signWith(Keys.hmacShaKeyFor(Jwt.SECRET.getBytes(StandardCharsets.UTF_8)))
                        .compact();

        for (String token : new String[] {"garbage", wrongKey, expired, refreshType, badIds}) {
            assertEquals(
                    401,
                    status(get("/api/v1/admin/users").header("Authorization", "Bearer " + token)),
                    token);
        }
        assertEquals(
                401,
                status(get("/api/v1/admin/users").header("Authorization", bearer().substring(7))));
    }

    @Test
    void aRevokedSessionLosesAccess() throws Exception {
        ROLE.set(Optional.empty());

        assertEquals(401, status(get("/api/v1/admin/users").header("Authorization", bearer())));
    }

    @Test
    void aDatabaseFailureReturnsServiceUnavailable() throws Exception {
        FAILURE.set(new DataAccessResourceFailureException("down"));

        var response =
                mvc.perform(get("/api/v1/admin/users").header("Authorization", bearer()))
                        .andReturn()
                        .getResponse();

        assertEquals(503, response.getStatus());
        assertEquals(
                "SERVICE_UNAVAILABLE", Mvc.body(response).path("data").path("errorCode").asText());
    }
}
