package com.resourcestorage.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.resourcestorage.exception.GlobalExceptionHandler;
import com.resourcestorage.features.projectkey.component.ProjectKeyGuard;
import com.resourcestorage.features.storage.controller.ProjectKeyFilter;

import jakarta.servlet.DispatcherType;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.servlet.HandlerExceptionResolver;

import java.util.List;

/**
 * Access rules.
 *
 * <ul>
 *   <li>Swagger and the project (admin) API need the login from app.storage.username/password.
 *   <li>Image upload and delete need a project key header; image files are public.
 * </ul>
 */
@Configuration
@EnableMethodSecurity
class StorageSecurity {

    private static final String REALM = "Resource Storage";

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

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    /** The single admin login, read from the YAML profile. */
    @Bean
    UserDetailsService adminUser(
            PasswordEncoder encoder,
            @Value("${app.storage.username}") String username,
            @Value("${app.storage.password}") String password) {
        var admin =
                User.withUsername(username)
                        .password(encoder.encode(password))
                        .roles("ADMIN")
                        .build();

        return new InMemoryUserDetailsManager(admin);
    }

    @Bean
    SecurityFilterChain storageRoutes(
            HttpSecurity http,
            ObjectMapper mapper,
            GlobalExceptionHandler apiErrors,
            ProjectKeyGuard projectKeys,
            @Qualifier("handlerExceptionResolver") HandlerExceptionResolver exceptionResolver)
            throws Exception {
        return http.csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(
                        config -> config.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .httpBasic(
                        basic ->
                                basic.realmName(REALM)
                                        .authenticationEntryPoint(
                                                (request, response, error) -> {
                                                    // 401 + header makes browsers and Swagger ask
                                                    // for the login
                                                    response.setHeader(
                                                            HttpHeaders.WWW_AUTHENTICATE,
                                                            "Basic realm=\"" + REALM + "\"");
                                                    apiErrors.write(
                                                            mapper,
                                                            response,
                                                            HttpStatus.UNAUTHORIZED,
                                                            new ServletWebRequest(request));
                                                }))
                .exceptionHandling(
                        errors ->
                                errors.accessDeniedHandler(
                                        (request, response, error) ->
                                                apiErrors.write(
                                                        mapper,
                                                        response,
                                                        HttpStatus.FORBIDDEN,
                                                        new ServletWebRequest(request))))
                .authorizeHttpRequests(
                        routes ->
                                routes.dispatcherTypeMatchers(DispatcherType.ERROR)
                                        .permitAll()
                                        .requestMatchers("/actuator/health", "/error")
                                        .permitAll()
                                        .requestMatchers(
                                                "/swagger-ui/**",
                                                "/swagger-ui.html",
                                                "/v3/api-docs/**",
                                                "/api/v1/admin/**")
                                        .hasRole("ADMIN")
                                        .requestMatchers("/api/v1/media/**")
                                        .permitAll()
                                        .requestMatchers(HttpMethod.GET, "/media/**")
                                        .permitAll()
                                        .requestMatchers(HttpMethod.HEAD, "/media/**")
                                        .permitAll()
                                        .anyRequest()
                                        .denyAll())
                .addFilterAfter(
                        new ProjectKeyFilter(projectKeys, exceptionResolver),
                        AuthorizationFilter.class)
                .build();
    }
}
