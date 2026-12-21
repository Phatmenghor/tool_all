package com.movie.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.exception.Errors;
import com.movie.features.auth.repository.AccountRepository;
import com.movie.features.auth.repository.AuthSessionRepository;
import com.movie.security.jwt.JWTGenerator;

import jakarta.servlet.DispatcherType;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** HTTP security: public reads, authenticated admin and user routes, CORS and the admin seed. */
@Configuration
@EnableMethodSecurity
public class Security {
    private static final int MAX_EMAIL_LENGTH = 254;
    private static final int MIN_PASSWORD_CODE_POINTS = 6;
    private static final int MAX_PASSWORD_BYTES = 72;
    private static final int BCRYPT_STRENGTH = 12;

    /** The authenticated account and the session its access token belongs to. */
    @lombok.Value
    public static class Principal implements java.security.Principal {
        long userId;
        UUID sessionId;

        @Override
        public String getName() {
            return Long.toString(userId);
        }
    }

    public static boolean validEmail(String value) {
        return value != null
                && value.length() <= MAX_EMAIL_LENGTH
                && value.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+");
    }

    public static boolean validPassword(String value) {
        return value != null
                && value.codePointCount(0, value.length()) >= MIN_PASSWORD_CODE_POINTS
                && value.getBytes(StandardCharsets.UTF_8).length <= MAX_PASSWORD_BYTES;
    }

    @Bean
    BCryptPasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(BCRYPT_STRENGTH);
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource() {
        var configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(List.of("*"));
        configuration.setAllowedMethods(List.of("*"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);

        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    /** Creates the configured administrator on first start; never overwrites an existing one. */
    @Bean
    ApplicationRunner seedAdmin(
            AccountRepository users,
            BCryptPasswordEncoder password,
            @Value("${app.admin.email}") String email,
            @Value("${app.admin.password}") String initialPassword) {
        return args -> {
            String normalized = email == null ? null : email.trim().toLowerCase(Locale.ROOT);
            if (!validPassword(initialPassword) || !validEmail(normalized)) {
                throw new IllegalArgumentException(
                        "Configure a valid admin email and a password of at least 6 characters and"
                                + " at most 72 UTF-8 bytes");
            }
            users.seedAdmin(normalized, password.encode(initialPassword));
        };
    }

    @Bean
    SecurityFilterChain chain(
            HttpSecurity http,
            AuthSessionRepository sessions,
            JWTGenerator jwt,
            ObjectMapper mapper,
            Errors errors)
            throws Exception {
        String[] publicReads = {
            "/api/v1/movies",
            "/api/v1/movies/*",
            "/api/v1/movies/*/sources",
            "/api/v1/categories",
            "/api/v1/movie-types",
            "/api/v1/groups",
            "/media/**"
        };
        return http.csrf(csrf -> csrf.disable()) // Bearer API; cookie endpoints require a custom
                // header.
                .cors(Customizer.withDefaults())
                .sessionManagement(
                        config -> config.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(
                        config ->
                                config.authenticationEntryPoint(
                                                (req, res, ex) ->
                                                        errors.write(
                                                                mapper,
                                                                res,
                                                                HttpStatus.UNAUTHORIZED,
                                                                new ServletWebRequest(req)))
                                        .accessDeniedHandler(
                                                (req, res, ex) ->
                                                        errors.write(
                                                                mapper,
                                                                res,
                                                                HttpStatus.FORBIDDEN,
                                                                new ServletWebRequest(req))))
                .authorizeHttpRequests(
                        config ->
                                config.dispatcherTypeMatchers(DispatcherType.ERROR)
                                        .permitAll()
                                        .requestMatchers(
                                                "/error",
                                                "/actuator/health",
                                                "/v3/api-docs/**",
                                                "/swagger-ui/**",
                                                "/swagger-ui.html")
                                        .permitAll()
                                        .requestMatchers("/api/v1/media/**")
                                        .authenticated()
                                        .requestMatchers(
                                                HttpMethod.POST,
                                                "/api/v1/auth/login",
                                                "/api/v1/auth/refresh",
                                                "/api/v1/auth/logout",
                                                "/api/v1/playback/events")
                                        .permitAll()
                                        .requestMatchers(HttpMethod.GET, publicReads)
                                        .permitAll()
                                        .requestMatchers(HttpMethod.HEAD, publicReads)
                                        .permitAll()
                                        .requestMatchers("/api/v1/admin/**", "/api/v1/users/**")
                                        .authenticated()
                                        .anyRequest()
                                        .denyAll())
                .addFilterBefore(
                        new JwtAuthenticationFilter(sessions, jwt, mapper, errors),
                        UsernamePasswordAuthenticationFilter.class)
                .build();
    }
}
