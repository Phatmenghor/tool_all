package com.shadowtools.security;

import com.shadowtools.shared.constants.HeaderNames;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.security.jwt.JWTAuthenticationFilter;
import com.shadowtools.security.jwt.JwtAccessDeniedHandler;
import com.shadowtools.security.jwt.JwtAuthEntryPoint;
import com.shadowtools.shared.constants.Access;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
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
@RequiredArgsConstructor
public class SecurityConfig {

    private static final long HSTS_MAX_AGE_SECONDS = 31_536_000;
    private static final long CORS_PREFLIGHT_MAX_AGE_SECONDS = 3600;
    private static final String ALL_PATHS = "/**";

    private final JwtAuthEntryPoint authEntryPoint;
    private final JwtAccessDeniedHandler accessDeniedHandler;
    private final JWTAuthenticationFilter jwtAuthenticationFilter;

    /** Browser origins allowed to call the API with credentials (comma separated, set per environment). */
    @Value("${app.cors.allowed-origins:http://localhost:3000,http://127.0.0.1:3000}")
    private List<String> corsAllowedOrigins;

    /** Optional origin patterns for development on a local network (for example http://192.168.*.*:3000); empty in production. */
    @Value("${app.cors.allowed-origin-patterns:}")
    private List<String> corsAllowedOriginPatterns;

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
                            auth.requestMatchers(HttpMethod.OPTIONS, ALL_PATHS)
                                    .permitAll()
                                    .requestMatchers(
                                            ApiPaths.AUTH_LOGIN,
                                            ApiPaths.AUTH_REGISTER,
                                            ApiPaths.AUTH_REFRESH,
                                            ApiPaths.AUTH_GOOGLE)
                                    .permitAll()
                                    .requestMatchers(ApiPaths.PUBLIC_ALL)
                                    .permitAll()
                                    .requestMatchers(
                                            ApiPaths.OPENAPI_DOCS, ApiPaths.SWAGGER_UI, ApiPaths.SWAGGER_UI_PAGE)
                                    .permitAll()
                                    .requestMatchers(ApiPaths.ACTUATOR_HEALTH_ALL, ApiPaths.ACTUATOR_INFO)
                                    .permitAll()
                                    .requestMatchers(ApiPaths.ACTUATOR_ALL)
                                    .hasAuthority(Access.ADMIN_AUTHORITY)
                                    .requestMatchers(ApiPaths.ADMIN_ALL)
                                    .hasAuthority(
                                            Access.ADMIN_AUTHORITY)
                                    .anyRequest()
                                    .authenticated();
                        })
                .addFilterBefore(
                        jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    /** Builds the CORS rules for the configured browser origins only. */
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(corsAllowedOrigins.stream().map(String::trim).filter(o -> !o.isEmpty()).toList());
        config.setAllowedOriginPatterns(
                corsAllowedOriginPatterns.stream().map(String::trim).filter(o -> !o.isEmpty()).toList());
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(
                List.of(
                        HeaderNames.AUTHORIZATION,
                        HeaderNames.REQUEST_ID,
                        HeaderNames.TRACE_ID,
                        HeaderNames.CONTENT_DISPOSITION));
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
        return new BCryptPasswordEncoder(12);
    }
}
