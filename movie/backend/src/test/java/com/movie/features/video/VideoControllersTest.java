package com.movie.features.video;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.video.controller.VideoPlaybackController;
import com.movie.features.video.controller.VideoProviderController;
import com.movie.features.video.controller.VideoSourceController;
import com.movie.features.video.dto.request.PlaybackEvent;
import com.movie.features.video.dto.request.SourceArtwork;
import com.movie.features.video.dto.request.UploadRequest;
import com.movie.features.video.dto.response.PlaybackConfig;
import com.movie.features.video.dto.response.PlaybackResponse;
import com.movie.features.video.dto.response.ProviderHealthResponse;
import com.movie.features.video.dto.response.ProviderResponse;
import com.movie.features.video.dto.response.ProviderTestResponse;
import com.movie.features.video.dto.response.SourceResponse;
import com.movie.features.video.dto.response.SourceVerificationResponse;
import com.movie.features.video.dto.response.ValidationResponse;
import com.movie.features.video.service.VideoPlaybackService;
import com.movie.features.video.service.VideoProviderService;
import com.movie.features.video.service.VideoSourceService;
import com.movie.shared.enums.EntityStatus;
import com.movie.support.Fake;
import com.movie.support.Mvc;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

/** Provider, source, playback and upload endpoints. */
class VideoControllersTest {
    private static final ProviderResponse PROVIDER =
            new ProviderResponse(
                    1,
                    "DAILYMOTION",
                    "Dailymotion",
                    EntityStatus.ACTIVE,
                    10,
                    true,
                    false,
                    "OK",
                    null,
                    "UP",
                    0,
                    null,
                    Instant.EPOCH,
                    false,
                    null,
                    0,
                    null,
                    null);
    private static final SourceResponse SOURCE =
            new SourceResponse(
                    5,
                    7,
                    1,
                    "DAILYMOTION",
                    "Main",
                    "https://www.dailymotion.com/video/x8abcde",
                    "https://www.dailymotion.com/embed/video/x8abcde",
                    "x8abcde",
                    10,
                    true,
                    "UNVERIFIED",
                    null,
                    null,
                    null,
                    null);

    private Fake<VideoProviderService> providers;
    private Fake<VideoSourceService> sources;
    private Fake<VideoPlaybackService> playback;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        providers =
                Fake.of(VideoProviderService.class)
                        .returns("providers", List.of(PROVIDER))
                        .returns("getProvider", PROVIDER)
                        .returns(
                                "health",
                                List.of(
                                        new ProviderHealthResponse(
                                                1,
                                                "DAILYMOTION",
                                                EntityStatus.ACTIVE,
                                                "UP",
                                                0,
                                                null,
                                                null,
                                                3,
                                                0)))
                        .returns("updateProvider", PROVIDER)
                        .returns(
                                "testProvider",
                                new ProviderTestResponse(true, "http_200", PROVIDER));
        sources =
                Fake.of(VideoSourceService.class)
                        .returns(
                                "validate",
                                new ValidationResponse(
                                        true,
                                        "DAILYMOTION",
                                        "x8abcde",
                                        "e",
                                        "s",
                                        null,
                                        null,
                                        null,
                                        null))
                        .returns("adminSources", List.of(SOURCE))
                        .returns("addSource", SOURCE)
                        .returns("updateSource", SOURCE)
                        .returns(
                                "verifySource",
                                new SourceVerificationResponse(true, "found", 60, "Title", SOURCE))
                        .returns("deleteSource", SOURCE)
                        .returns("updateArtwork", SOURCE);
        playback =
                Fake.of(VideoPlaybackService.class)
                        .returns(
                                "publicSources",
                                new PlaybackResponse(new PlaybackConfig(15000, 1), List.of()))
                        .on("playbackEvent", args -> null);
        mvc =
                Mvc.of(
                        new VideoProviderController(providers.build()),
                        new VideoSourceController(sources.build()),
                        new VideoPlaybackController(playback.build()));
    }

    private static final String ADMIN = "/api/v1/admin";

    @Test
    void providerEndpoints() throws Exception {
        assertEquals(
                "DAILYMOTION",
                Mvc.body(mvc.perform(get(ADMIN + "/providers")).andReturn().getResponse())
                        .path("data")
                        .path(0)
                        .path("provider_code")
                        .asText());
        assertEquals(
                200,
                mvc.perform(get(ADMIN + "/providers/1")).andReturn().getResponse().getStatus());
        assertEquals(
                200,
                mvc.perform(get(ADMIN + "/providers/health"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                200,
                mvc.perform(
                                Mvc.json(
                                        put(ADMIN + "/providers/1"),
                                        "{\"enabled\":false,\"priority\":5,\"allowed_origins\":[\"https://tube.example.org\"]}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        var test = mvc.perform(post(ADMIN + "/providers/1/test")).andReturn().getResponse();
        assertEquals(200, test.getStatus());
        assertTrue(Mvc.body(test).path("data").path("ok").asBoolean());
    }

    @Test
    void providerUpdateValidation() throws Exception {
        var response =
                mvc.perform(
                                Mvc.json(
                                        put(ADMIN + "/providers/1"),
                                        "{\"priority\":0,\"display_name\":\""
                                                + "n".repeat(51)
                                                + "\",\"allowed_origins\":[\"\"]}"))
                        .andReturn()
                        .getResponse();

        var fields = Mvc.body(response).path("data").path("fields");
        assertEquals(400, response.getStatus());
        assertTrue(fields.has("priority") && fields.has("display_name"));
        assertEquals(0, providers.count("updateProvider"));
    }

    @Test
    void providerNotFoundAndBadId() throws Exception {
        var missing =
                Mvc.of(
                        new VideoProviderController(
                                Fake.of(VideoProviderService.class)
                                        .on(
                                                "getProvider",
                                                args -> {
                                                    throw new ResponseStatusException(
                                                            HttpStatus.NOT_FOUND,
                                                            "Record not found");
                                                })
                                        .build()));

        assertEquals(
                404,
                missing.perform(get(ADMIN + "/providers/9")).andReturn().getResponse().getStatus());
        assertEquals(
                400,
                mvc.perform(get(ADMIN + "/providers/x")).andReturn().getResponse().getStatus());
    }

    @Test
    void validateSource() throws Exception {
        var ok =
                mvc.perform(
                                Mvc.json(
                                        post(ADMIN + "/sources/validate"),
                                        "{\"provider\":\"DAILYMOTION\",\"url\":\"x8abcde\",\"check\":true}"))
                        .andReturn()
                        .getResponse();
        assertEquals(200, ok.getStatus());
        assertTrue(Mvc.body(ok).path("data").path("valid").asBoolean());

        var invalid =
                mvc.perform(
                                Mvc.json(
                                        post(ADMIN + "/sources/validate"),
                                        "{\"provider\":\"\",\"url\":\"\"}"))
                        .andReturn()
                        .getResponse();
        assertEquals(400, invalid.getStatus());
        assertTrue(Mvc.body(invalid).path("data").path("fields").has("url"));
    }

    @Test
    void sourceEndpoints() throws Exception {
        var base = ADMIN + "/movies/7/sources";
        assertEquals(200, mvc.perform(get(base)).andReturn().getResponse().getStatus());
        var created =
                mvc.perform(
                                Mvc.json(
                                        post(base),
                                        "{\"provider\":\"DAILYMOTION\",\"url\":\"x8abcde\",\"priority\":3}"))
                        .andReturn()
                        .getResponse();
        assertEquals(201, created.getStatus());
        assertEquals(
                200,
                mvc.perform(Mvc.json(put(base + "/5"), "{\"enabled\":false}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                200, mvc.perform(post(base + "/5/verify")).andReturn().getResponse().getStatus());
        assertEquals(200, mvc.perform(delete(base + "/5")).andReturn().getResponse().getStatus());
    }

    @Test
    void updatesArtworkFromAFileLink() throws Exception {
        var path = "/api/v1/admin/movies/7/sources/5/image";
        var response =
                mvc.perform(
                                Mvc.json(
                                        put(path),
                                        "{\"image_url\":\"/media/movie/2026-12/00000000-0000-0000-0000-000000000001\"}"))
                        .andReturn()
                        .getResponse();
        assertEquals(200, response.getStatus());
        var request = (SourceArtwork) sources.argsOf(sources.calls().size() - 1)[2];
        assertTrue(request.getImage_url().startsWith("/media/movie/"));
        assertEquals(
                400, mvc.perform(Mvc.json(put(path), "{}")).andReturn().getResponse().getStatus());
    }

    @Test
    void sourceValidationAndConflict() throws Exception {
        var base = ADMIN + "/movies/7/sources";
        assertEquals(
                400,
                mvc.perform(Mvc.json(post(base), "{\"provider\":\"DAILYMOTION\"}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                400,
                mvc.perform(
                                Mvc.json(
                                        post(base),
                                        "{\"provider\":\"D\",\"url\":\"u\",\"priority\":1001}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                400,
                mvc.perform(Mvc.json(put(base + "/5"), "{\"priority\":0}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());

        var conflict =
                Mvc.of(
                        new VideoSourceController(
                                Fake.of(VideoSourceService.class)
                                        .on(
                                                "addSource",
                                                args -> {
                                                    throw new ResponseStatusException(
                                                            HttpStatus.CONFLICT,
                                                            "This video source is already added to"
                                                                    + " the movie");
                                                })
                                        .build()));
        var response =
                conflict.perform(
                                Mvc.json(
                                        post(base),
                                        "{\"provider\":\"DAILYMOTION\",\"url\":\"x8abcde\"}"))
                        .andReturn()
                        .getResponse();
        assertEquals(409, response.getStatus());
        assertEquals("CONFLICT", Mvc.body(response).path("data").path("errorCode").asText());
    }

    @Test
    void invalidSourceUsesTheVideoSourceErrorCode() throws Exception {
        var failing =
                Mvc.of(
                        new VideoSourceController(
                                Fake.of(VideoSourceService.class)
                                        .on(
                                                "addSource",
                                                args -> {
                                                    throw com.movie.exception.ApiException
                                                            .badRequest(
                                                                    "INVALID_VIDEO_SOURCE",
                                                                    "Unsupported provider");
                                                })
                                        .build()));

        var response =
                failing.perform(
                                Mvc.json(
                                        post(ADMIN + "/movies/7/sources"),
                                        "{\"provider\":\"X\",\"url\":\"u\"}"))
                        .andReturn()
                        .getResponse();

        assertEquals(400, response.getStatus());
        assertEquals(
                "INVALID_VIDEO_SOURCE", Mvc.body(response).path("data").path("errorCode").asText());
    }

    @Test
    void publicSourcesAndPlaybackEvents() throws Exception {
        var sources = mvc.perform(get("/api/v1/movies/7/sources")).andReturn().getResponse();
        assertEquals(200, sources.getStatus());
        assertEquals(
                15000,
                Mvc.body(sources).path("data").path("config").path("readinessTimeoutMs").asInt());

        var event =
                mvc.perform(
                                Mvc.json(
                                        post("/api/v1/playback/events"),
                                        "{\"movie_id\":7,\"source_id\":5,\"event_type\":\"playing\"}"))
                        .andReturn()
                        .getResponse();
        assertEquals(200, event.getStatus());
        assertEquals("Playback event recorded", Mvc.body(event).path("message").asText());
        var forwarded = (PlaybackEvent) playback.argsOf(playback.calls().size() - 1)[0];
        assertEquals(7L, forwarded.getMovie_id());
        assertEquals(5L, forwarded.getSource_id());
        assertEquals("playing", forwarded.getEvent_type());
    }

    @Test
    void playbackEventValidation() throws Exception {
        for (String body :
                List.of(
                        "{}",
                        "{\"movie_id\":7,\"event_type\":\"exploded\"}",
                        "{\"movie_id\":-1,\"event_type\":\"ready\"}",
                        "{\"movie_id\":7,\"event_type\":\"error\",\"error_code\":\"BAD CODE\"}")) {
            var response =
                    mvc.perform(Mvc.json(post("/api/v1/playback/events"), body))
                            .andReturn()
                            .getResponse();
            assertEquals(400, response.getStatus(), body);
        }
        assertEquals(0, playback.count("playbackEvent"));
    }

    @Test
    void playbackRateLimitIsReported() throws Exception {
        var limited =
                Mvc.of(
                        new VideoPlaybackController(
                                Fake.of(VideoPlaybackService.class)
                                        .on(
                                                "playbackEvent",
                                                args -> {
                                                    throw new ResponseStatusException(
                                                            HttpStatus.TOO_MANY_REQUESTS,
                                                            "Slow down");
                                                })
                                        .build()));

        var response =
                limited.perform(
                                Mvc.json(
                                        post("/api/v1/playback/events"),
                                        "{\"movie_id\":7,\"event_type\":\"ready\"}"))
                        .andReturn()
                        .getResponse();

        assertEquals(429, response.getStatus());
        assertEquals("RATE_LIMITED", Mvc.body(response).path("data").path("errorCode").asText());
    }

    // ----- upload -----

    private static final MockMultipartFile VIDEO =
            new MockMultipartFile("file", "a.mp4", "video/mp4", new byte[] {1});

    @Test
    void uploadSubmitsTheVideoToTheProvider() throws Exception {
        var uploads =
                Fake.of(VideoSourceService.class)
                        .returns(
                                "upload",
                                new UploadedVideo(
                                        "DAILYMOTION",
                                        "https://www.dailymotion.com/video/x8abcde"));
        var upload = Mvc.of(new VideoSourceController(uploads.build()));

        var response =
                upload.perform(
                                multipart(ADMIN + "/movies/7/sources/upload")
                                        .file(VIDEO)
                                        .param("provider", "DAILYMOTION")
                                        .param("title", "Trailer")
                                        .param("publicAccess", "true"))
                        .andReturn()
                        .getResponse();

        assertEquals(201, response.getStatus(), response.getContentAsString());
        assertEquals(
                "https://www.dailymotion.com/video/x8abcde",
                Mvc.body(response).path("data").path("url").asText());
        assertEquals(7L, uploads.argsOf(0)[0]);
        var request = (UploadRequest) uploads.argsOf(0)[1];
        assertTrue(request.isPublicAccess());
        assertEquals("Trailer", request.getTitle());
    }

    @Test
    void uploadValidatesAndMapsServiceErrors() throws Exception {
        var failing =
                Mvc.of(
                        new VideoSourceController(
                                Fake.of(VideoSourceService.class)
                                        .on(
                                                "upload",
                                                args -> {
                                                    throw new ResponseStatusException(
                                                            HttpStatus.CONFLICT,
                                                            "Upload is unavailable for this"
                                                                    + " provider");
                                                })
                                        .build()));
        var base = ADMIN + "/movies/7/sources/upload";

        assertEquals(
                400,
                failing.perform(
                                multipart(base)
                                        .param("provider", "DAILYMOTION")
                                        .param("title", "T"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                400,
                failing.perform(
                                multipart(base)
                                        .file(VIDEO)
                                        .param("provider", "VIMEO")
                                        .param("title", "T"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                400,
                failing.perform(
                                multipart(base)
                                        .file(VIDEO)
                                        .param("provider", "DAILYMOTION")
                                        .param("title", " "))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                409,
                failing.perform(
                                multipart(base)
                                        .file(VIDEO)
                                        .param("provider", "DAILYMOTION")
                                        .param("title", "T"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
    }
}
