package com.resourcestorage.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.resourcestorage.exception.GlobalExceptionHandler;
import com.resourcestorage.features.projectkey.component.ProjectKeyGenerator;
import com.resourcestorage.features.projectkey.component.ProjectKeyGuard;
import com.resourcestorage.features.projectkey.repository.ProjectKeyRepository;
import com.resourcestorage.features.storage.component.ImageDelivery;
import com.resourcestorage.features.storage.controller.StorageController;
import com.resourcestorage.features.storage.dto.response.AssetResponse;
import com.resourcestorage.features.storage.dto.response.StoredImageResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.features.storage.service.StorageService;
import com.resourcestorage.shared.constant.StorageHeaders;

import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.Part;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.jackson.JacksonAutoConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockPart;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.multipart.support.StandardServletMultipartResolver;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import java.io.IOException;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.Optional;
import java.util.UUID;

@SpringJUnitWebConfig(ProjectKeyFilterTest.Config.class)
@TestPropertySource(properties = {"app.storage.username=test", "app.storage.password=test"})
class ProjectKeyFilterTest {
    private static final String KEY = "project-key-for-tests-only-1234567890";
    private static final String PROJECT = "sample";
    private static final UUID ASSET_ID = UUID.fromString("5e35bd53-b8af-4cb6-af27-ef10dee57801");

    @Autowired private WebApplicationContext context;
    @Autowired private ObjectMapper mapper;

    private MockMvc mvc;
    private boolean multipartParsed;

    @BeforeEach
    void setUp() {
        mvc =
                MockMvcBuilders.webAppContextSetup(context)
                        .addFilters(
                                trackMultipartParsing(),
                                context.getBean("springSecurityFilterChain", Filter.class))
                        .build();
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/v1/media/upload", "/api/v1/media/upload/multi"})
    void rejectsMissingAndUnknownKeysBeforeParsingEitherUpload(String path) throws Exception {
        assertDenied(mvc.perform(post(path).contentType(MediaType.MULTIPART_FORM_DATA)));
        assertDenied(
                mvc.perform(
                        post(path)
                                .contentType(MediaType.MULTIPART_FORM_DATA)
                                .header(
                                        StorageHeaders.PROJECT_KEY,
                                        "unknown-project-key-123456789012345")));
        assertFalse(multipartParsed);
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/v1/media/upload", "/api/v1/media/upload/multi"})
    void authorizedUploadsParseMultipartAndUseProjectCode(String path) throws Exception {
        mvc.perform(
                        post(path)
                                .contentType(MediaType.MULTIPART_FORM_DATA)
                                .header(StorageHeaders.PROJECT_KEY, " " + KEY + " ")
                                .with(
                                        request -> {
                                            request.addPart(
                                                    new MockPart(
                                                            "file", "image.png", new byte[] {1}));
                                            return request;
                                        }))
                .andExpect(status().isCreated());
        assertTrue(multipartParsed);
    }

    @Test
    void deletionRequiresAKeyAndPublicReadDoesNot() throws Exception {
        String path = "/api/v1/media/" + ASSET_ID;
        assertDenied(mvc.perform(delete(path)));
        mvc.perform(delete(path).header(StorageHeaders.PROJECT_KEY, KEY))
                .andExpect(status().isOk());
        mvc.perform(get("/media/sample/2026-12/" + ASSET_ID)).andExpect(status().isOk());
    }

    private void assertDenied(ResultActions result) throws Exception {
        var response = result.andExpect(status().isForbidden()).andReturn().getResponse();
        assertEquals(MediaType.APPLICATION_JSON_VALUE, response.getContentType());
        assertEquals("no-store", response.getHeader(HttpHeaders.CACHE_CONTROL));
        var body = mapper.readTree(response.getContentAsByteArray());
        assertFalse(body.path("success").asBoolean(true));
        assertEquals("Invalid project key or project access denied", body.path("message").asText());
        assertEquals(
                mapper.readTree(
                        """
                        {"errorCode":"FORBIDDEN"}
                        """),
                body.get("data"));
        assertTrue(body.path("timestamp").isTextual());
    }

    private Filter trackMultipartParsing() {
        return new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(
                    HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                    throws ServletException, IOException {
                chain.doFilter(
                        new HttpServletRequestWrapper(request) {
                            @Override
                            public Collection<Part> getParts()
                                    throws IOException, ServletException {
                                multipartParsed = true;
                                return super.getParts();
                            }
                        },
                        response);
            }
        };
    }

    @Configuration(proxyBeanMethods = false)
    @EnableWebMvc
    @EnableWebSecurity
    @Import({
        StorageSecurity.class,
        StorageController.class,
        ImageDelivery.class,
        GlobalExceptionHandler.class,
        JacksonAutoConfiguration.class
    })
    static class Config {

        @Bean
        StandardServletMultipartResolver multipartResolver() {
            return new StandardServletMultipartResolver();
        }

        @Bean
        ProjectKeyGuard projectKeys() {
            var repository =
                    stub(
                            ProjectKeyRepository.class,
                            (proxy, method, args) -> {
                                assertEquals("resolveActiveKey", method.getName());
                                return KEY.equals(args[0])
                                        ? Optional.of(PROJECT)
                                        : Optional.empty();
                            });
            return new ProjectKeyGuard(repository, new ProjectKeyGenerator());
        }

        @Bean
        StorageService media() {
            return stub(
                    StorageService.class,
                    (proxy, method, args) ->
                            switch (method.getName()) {
                                case "upload", "uploadMulti" -> {
                                    assertEquals(PROJECT, args[0]);
                                    yield new UploadResponse("/media/sample/image", null);
                                }
                                case "delete" -> {
                                    assertEquals(PROJECT, args[0]);
                                    assertEquals(ASSET_ID, args[1]);
                                    yield new AssetResponse(
                                            ASSET_ID, null, PROJECT, null, null, null, 1);
                                }
                                case "read" ->
                                        new StoredImageResponse(
                                                "image/jpeg",
                                                1,
                                                ASSET_ID,
                                                new ByteArrayResource(new byte[] {1}));
                                default -> throw new AssertionError(method);
                            });
        }

        private static <T> T stub(Class<T> type, InvocationHandler handler) {
            return type.cast(
                    Proxy.newProxyInstance(
                            type.getClassLoader(),
                            new Class<?>[] {type},
                            (proxy, method, args) ->
                                    switch (method.getName()) {
                                        case "hashCode" -> System.identityHashCode(proxy);
                                        case "equals" -> proxy == args[0];
                                        case "toString" -> type.getSimpleName() + " stub";
                                        default -> handler.invoke(proxy, method, args);
                                    }));
        }
    }
}
