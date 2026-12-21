package com.movie.features.middleware.media;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import com.movie.exception.ApiException;
import com.movie.features.middleware.media.component.MediaStorageClient;
import com.movie.features.middleware.media.controller.MediaGateway;
import com.movie.features.middleware.media.dto.request.MediaMultiUploadRequest;
import com.movie.features.middleware.media.dto.request.MediaUploadRequest;
import com.movie.features.middleware.media.dto.request.VariantMode;
import com.movie.features.middleware.media.dto.response.UploadResponse;
import com.movie.features.middleware.media.service.MediaUploads;
import com.movie.features.middleware.media.service.impl.MediaServiceImpl;
import com.movie.shared.dto.ApiResponse;
import com.movie.support.Fake;
import com.movie.support.Mvc;
import com.movie.support.StubTransport;
import com.movie.support.TestData;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Resource Storage integration: gateway endpoints, HTTP client contract and path rules. */
class MediaTest {
    private static final String BASE = "http://storage.test";
    private static final String KEY = "project-key";
    private static final String PATH = "/media/movie/2026-12/" + TestData.ID;
    private static final String OK_UPLOAD =
            "{\"success\":true,\"message\":\"ok\",\"data\":{\"url\":\"" + PATH + "\"}}";
    private static final MockMultipartFile FILE =
            new MockMultipartFile("file", "a.png", "image/png", new byte[] {1, 2, 3});

    private StubTransport transport;
    private MediaStorageClient client;

    @BeforeEach
    void setUp() {
        transport = new StubTransport().respondWith(HttpStatus.OK, OK_UPLOAD);
        client =
                new MediaStorageClient(
                        RestClient.builder().baseUrl(BASE).requestFactory(transport).build(), KEY);
    }

    private StubTransport.Sent only() {
        assertEquals(1, transport.sent().size());
        return transport.sent().getFirst();
    }

    // ----- client -----

    @Test
    void uploadSendsTheProjectKeyAndVariants() {
        var result = client.upload(FILE, VariantMode.SMALL);

        assertEquals(PATH, result.getData().getUrl());
        var request = only();
        assertEquals(HttpMethod.POST, request.method());
        assertEquals(BASE + "/api/v1/media/upload", request.uri().toString());
        assertEquals(KEY, request.headers().getFirst("X-Project-Key"));
        assertTrue(request.body().contains("SMALL"));
        assertTrue(
                request.headers().getContentType().isCompatibleWith(MediaType.MULTIPART_FORM_DATA));
    }

    @Test
    void uploadMultiUsesTheMultiPathAndReturnsAllSizes() {
        transport.respondWith(
                HttpStatus.CREATED,
                "{\"success\":true,\"message\":\"ok\",\"data\":{\"urls\":{\"sm\":\"/s\",\"md\":\"/m\",\"o\":\"/o\"}}}");

        var result = client.uploadMulti(FILE);

        assertEquals(Map.of("sm", "/s", "md", "/m", "o", "/o"), result.getData().getUrls());
        assertNull(result.getData().getUrl());
        assertEquals(BASE + "/api/v1/media/upload/multi", only().uri().toString());
        assertEquals(KEY, only().headers().getFirst("X-Project-Key"));
    }

    @Test
    void deleteCallsTheIdEndpoint() {
        transport.respondWith(
                HttpStatus.OK,
                "{\"success\":true,\"message\":\"ok\",\"data\":{\"id\":\""
                        + TestData.ID
                        + "\",\"path\":\""
                        + PATH
                        + "\",\"bytes\":3}}");

        assertEquals(PATH, client.delete(TestData.ID).getData().getPath());
        assertEquals(HttpMethod.DELETE, only().method());
        assertEquals(BASE + "/api/v1/media/" + TestData.ID, only().uri().toString());
        assertEquals(KEY, only().headers().getFirst("X-Project-Key"));
    }

    @Test
    void storageClientErrorsKeepTheirCodeAndFields() {
        transport.respondWith(
                HttpStatus.BAD_REQUEST,
                "{\"success\":false,\"message\":\"Bad"
                    + " image\",\"data\":{\"errorCode\":\"VALIDATION_FAILED\",\"fields\":{\"file\":\"required\"}}}");

        var error = assertThrows(ApiException.class, () -> client.upload(FILE, null));

        assertEquals(400, error.getStatusCode().value());
        assertEquals("VALIDATION_FAILED", error.code());
        assertEquals(Map.of("file", "Invalid value"), error.fields());
    }

    @Test
    void storageOutagesAuthFailuresAndBadBodiesBecomeServiceUnavailable() {
        for (var status :
                new HttpStatus[] {
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    HttpStatus.UNAUTHORIZED,
                    HttpStatus.FORBIDDEN,
                    HttpStatus.FOUND
                }) {
            transport.respondWith(status, "");
            var error =
                    assertThrows(
                            ApiException.class, () -> client.delete(TestData.ID), status.name());
            assertEquals(503, error.getStatusCode().value(), status.name());
            assertEquals("SERVICE_UNAVAILABLE", error.code());
        }
        transport.respondWith(HttpStatus.OK, "{\"success\":true,\"message\":\"x\"}");
        assertEquals(
                503,
                assertThrows(ApiException.class, () -> client.delete(TestData.ID))
                        .getStatusCode()
                        .value());
        transport.respondWith(HttpStatus.NOT_FOUND, "{\"success\":true}");
        assertEquals(
                503,
                assertThrows(ApiException.class, () -> client.delete(TestData.ID))
                        .getStatusCode()
                        .value());
    }

    // ----- path rules and cleanup -----

    @Test
    void assetAcceptsStoragePathsAndUrlsAndRejectsEverythingElse() {
        var references = new MediaServiceImpl(null, cleanup);

        assertEquals(PATH, references.asset(PATH));
        assertEquals(PATH, references.asset("https://cdn.example.com" + PATH));
        assertNull(references.asset(null));
        assertNull(references.asset("  "));
        for (String bad :
                new String[] {
                    "/media/x",
                    "/other/movie/2026-12/" + TestData.ID,
                    "/media/movie/2026-12/not-a-uuid-not-a-uuid-not-a-uuid-1234",
                    "http://[bad",
                    PATH + "/extra",
                    "../media/movie/2026-12/" + TestData.ID
                }) {
            var error =
                    assertThrows(ResponseStatusException.class, () -> references.asset(bad), bad);
            assertEquals(400, error.getStatusCode().value());
        }
    }

    @Test
    void replacementQueuesOnlyChangedStorageImagesWithoutDeletingRemotely() {
        var references = new MediaServiceImpl(null, cleanup);
        references.deleteReplacedPath(PATH, PATH);
        references.deleteReplacedPath(null, PATH);
        references.deleteReplacedPath("https://external.example/a.png", null);
        references.deleteReplacedPath("/media/movie/2026-12/not-an-id", null);
        assertEquals(List.of(), queued);
        references.deleteReplacedPath(PATH, "/media/movie/2026-12/" + UUID.randomUUID());
        assertEquals(List.of(TestData.ID), queued);
        assertEquals(0, transport.sent().size());
    }

    private final List<UUID> queued = new java.util.ArrayList<>();
    private final List<UUID> registered = new java.util.ArrayList<>();
    private final com.movie.features.middleware.media.repository.MediaCleanupRepository cleanup =
            new com.movie.features.middleware.media.repository.MediaCleanupRepository(null) {
                @Override
                public void lock(UUID id) {}

                @Override
                public boolean deleted(UUID id) {
                    return false;
                }

                @Override
                public void register(UUID id, long uploaderId) {
                    registered.add(id);
                }

                @Override
                public boolean ownedBy(UUID id, long uploaderId) {
                    return uploaderId == 1L && registered.contains(id);
                }

                @Override
                public void enqueue(UUID id) {
                    queued.add(id);
                }
            };

    // ----- service and gateway -----

    @Test
    void uploadsDelegateToTheClient() {
        var uploads = new MediaServiceImpl(client, cleanup);

        assertEquals(
                PATH,
                uploads.upload(new MediaUploadRequest(FILE, VariantMode.BOTH), 1L)
                        .getData()
                        .getUrl());
        assertEquals(
                PATH,
                uploads.uploadMulti(new MediaMultiUploadRequest(FILE), 1L).getData().getUrl());
        assertEquals(2, transport.sent().size());
        assertTrue(transport.sent().get(1).uri().getPath().endsWith("/upload/multi"));
    }

    @Test
    void registersEachAssetOnceAndRejectsMalformedResultsBeforeRegistering() {
        var uploads = new MediaServiceImpl(client, cleanup);
        var request = new MediaMultiUploadRequest(FILE);
        transport.respondWith(
                HttpStatus.OK,
                """
                {"success":true,"data":{"urls":{"sm":"%s","md":"not-an-asset"}}}
                """
                        .formatted(PATH));

        assertEquals(
                503,
                assertThrows(ApiException.class, () -> uploads.uploadMulti(request, 1L))
                        .getStatusCode()
                        .value());
        assertTrue(registered.isEmpty());

        transport.respondWith(
                HttpStatus.OK,
                """
                {"success":true,"data":{"url":"%s","urls":{"sm":"%s","md":"%s"}}}
                """
                        .formatted(PATH, PATH, PATH));
        uploads.uploadMulti(request, 1L);
        assertEquals(List.of(TestData.ID), registered);
        assertEquals(PATH, uploads.profileAsset(PATH, 1L, null));
        assertEquals(
                403,
                assertThrows(ApiException.class, () -> uploads.profileAsset(PATH, 2L, null))
                        .getStatusCode()
                        .value());
    }

    private static MediaUploads fakeUploads() {
        var uploaded = ApiResponse.success("Image uploaded", new UploadResponse(PATH, null));
        return Fake.of(MediaUploads.class)
                .returns("upload", uploaded)
                .returns("uploadMulti", uploaded)
                .on(
                        "delete",
                        args -> {
                            throw new ResponseStatusException(
                                    HttpStatus.NOT_FOUND, "Record not found");
                        })
                .build();
    }

    @Test
    void gatewayUploadsReturnCreated() throws Exception {
        var mvc = Mvc.of(new MediaGateway(fakeUploads()));

        Mvc.signIn();
        try {
            for (String path :
                    new String[] {"/api/v1/media/upload", "/api/v1/media/upload/multi"}) {
                var response = mvc.perform(multipart(path).file(FILE)).andReturn().getResponse();
                assertEquals(201, response.getStatus(), path);
                assertEquals(PATH, Mvc.body(response).path("data").path("url").asText());
                assertTrue(!Mvc.body(response).path("data").has("urls"));
            }
        } finally {
            Mvc.signOut();
        }
    }

    @Test
    void gatewayUploadRequiresAFileAndAKnownVariant() throws Exception {
        var mvc = Mvc.of(new MediaGateway(fakeUploads()));

        var noFile = mvc.perform(multipart("/api/v1/media/upload")).andReturn().getResponse();
        assertEquals(400, noFile.getStatus());
        assertEquals("VALIDATION_FAILED", Mvc.body(noFile).path("data").path("errorCode").asText());
        var badVariant =
                mvc.perform(multipart("/api/v1/media/upload").file(FILE).param("variants", "HUGE"))
                        .andReturn()
                        .getResponse();
        assertEquals(400, badVariant.getStatus());
        assertEquals(
                400,
                mvc.perform(multipart("/api/v1/media/upload/multi"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
    }

    @Test
    void gatewayDeleteMapsErrors() throws Exception {
        var mvc = Mvc.of(new MediaGateway(fakeUploads()));

        assertEquals(
                404,
                mvc.perform(delete("/api/v1/media/" + TestData.ID))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                400,
                mvc.perform(delete("/api/v1/media/abc")).andReturn().getResponse().getStatus());
    }
}
