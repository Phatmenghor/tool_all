package com.movie.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.config.WebMvcConfig;
import com.movie.exception.Errors;
import com.movie.security.Security;
import com.movie.shared.component.ApiCacheControlFilter;

import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;
import java.util.UUID;

/** Standalone MockMvc with the production error advice, input trimming and the principal. */
public final class Mvc {
    public static final ObjectMapper JSON = new ObjectMapper().findAndRegisterModules();
    public static final Security.Principal ADMIN = new Security.Principal(1L, UUID.randomUUID());

    private Mvc() {}

    public static MockMvc of(Object... controllers) {
        return MockMvcBuilders.standaloneSetup(controllers)
                .addFilters(new ApiCacheControlFilter())
                .setControllerAdvice(new Errors(), new WebMvcConfig())
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
    }

    /** Signs {@link #ADMIN} in for the current thread. */
    public static void signIn() {
        SecurityContextHolder.getContext()
                .setAuthentication(
                        new UsernamePasswordAuthenticationToken(
                                ADMIN, null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
    }

    public static void signOut() {
        SecurityContextHolder.clearContext();
    }

    public static MockHttpServletRequestBuilder json(
            MockHttpServletRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    public static JsonNode body(MockHttpServletResponse response) throws Exception {
        return JSON.readTree(response.getContentAsString());
    }
}
