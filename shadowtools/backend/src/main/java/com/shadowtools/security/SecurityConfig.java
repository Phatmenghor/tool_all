package com.shadowtools.security;

import com.shadowtools.config.AppProperties;
import com.shadowtools.security.jwt.JWTAuthenticationFilter;
import com.shadowtools.security.jwt.JwtAccessDeniedHandler;
import com.shadowtools.security.jwt.JwtAuthEntryPoint;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

/** Configures authentication, route authorization and CORS. */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true)
@RequiredArgsConstructor
public class SecurityConfig {

    private static final long HSTS_MAX_AGE_SECONDS = 31_536_000;
    private static final long CORS_PREFLIGHT_MAX_AGE_SECONDS = 3600;
    private static final int PASSWORD_HASH_STRENGTH = 12;
    private static final String ALL_PATHS = "/**";

    private final JwtAuthEntryPoint authEntryPoint;
    private final JwtAccessDeniedHandler accessDeniedHandler;
    private final JWTAuthenticationFilter jwtAuthenticationFilter;
    private final AppProperties appProperties;

    /**
     * The standalone OTP test endpoints are public only while this flag is on (local / test); off
     * in production.
     */
    @org.springframework.beans.factory.annotation.Value("${app.otp.expose-test-endpoints:false}")
    private boolean exposeOtpTestEndpoints;

    /** Applies stateless JWT authentication and endpoint authorization. */
    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http.cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .exceptionHandling(
                        ex ->
                                ex.authenticationEntryPoint(authEntryPoint)
                                        .accessDeniedHandler(accessDeniedHandler))
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(
                        h ->
                                h.contentTypeOptions(c -> {})
                                        .frameOptions(f -> f.deny())
                                        .httpStrictTransportSecurity(
                                                hsts ->
                                                        hsts.includeSubDomains(true)
                                                                .maxAgeInSeconds(
                                                                        HSTS_MAX_AGE_SECONDS))
                                        .referrerPolicy(
                                                r ->
                                                        r.policy(
                                                                ReferrerPolicyHeaderWriter
                                                                        .ReferrerPolicy
                                                                        .STRICT_ORIGIN_WHEN_CROSS_ORIGIN)))
                .authorizeHttpRequests(
                        auth -> {
                            if (exposeOtpTestEndpoints)
                                auth.requestMatchers(
                                                HttpMethod.POST,
                                                "/api/v1/auth/otp/send",
                                                "/api/v1/auth/otp/verify")
                                        .permitAll();
                            auth.requestMatchers(HttpMethod.OPTIONS, ALL_PATHS)
                                    .permitAll()
                                    .requestMatchers(
                                            "/api/v1/auth/login",
                                            "/api/v1/auth/register",
                                            "/api/v1/auth/refresh",
                                            "/api/v1/auth/google")
                                    .permitAll()
                                    .requestMatchers("/api/v1/public/**")
                                    .permitAll()
                                    .requestMatchers(
                                            "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html")
                                    .permitAll()
                                    .requestMatchers(
                                            "/actuator/health/**",
                                            "/actuator/info",
                                            "/actuator/prometheus")
                                    .permitAll()
                                    .requestMatchers("/api/v1/admin/**")
                                    .hasAuthority(
                                            com.shadowtools.shared.constants.Access.ADMIN_AUTHORITY)
                                    .anyRequest()
                                    .authenticated();
                        })
                .addFilterBefore(
                        jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    /** Builds the CORS rules from the configured frontend origins. */
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        appProperties.getCorsAllowedOrigins().forEach(config::addAllowedOriginPattern);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(
                List.of("Authorization", "X-Request-ID", "X-Trace-ID", "Content-Disposition"));
        config.setAllowCredentials(true);
        config.setMaxAge(CORS_PREFLIGHT_MAX_AGE_SECONDS);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration(ALL_PATHS, config);
        return source;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration cfg)
            throws Exception {
        return cfg.getAuthenticationManager();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(PASSWORD_HASH_STRENGTH);
    }
}
