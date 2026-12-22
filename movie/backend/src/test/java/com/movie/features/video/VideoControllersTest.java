package com.movie.features.video;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.video.controller.VideoController;
import com.movie.features.video.controller.VideoProviderController;
import com.movie.features.video.dto.request.UploadRequest;
import com.movie.features.video.dto.response.ProviderHealthResponse;
import com.movie.features.video.dto.response.ProviderResponse;
import com.movie.features.video.dto.response.ProviderTestResponse;
import com.movie.features.video.dto.response.ValidationResponse;
import com.movie.features.video.service.VideoProviderService;
import com.movie.features.video.service.VideoService;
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
import java.util.UUID;

/** Provider management, video upload and preview endpoints. */
class VideoControllersTest {
    private static final UUID PROVIDER_ID =
            UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final UUID MISSING_ID =
            UUID.fromString("99999999-9999-9999-9999-999999999999");
    private static final ProviderResponse PROVIDER =
            new ProviderResponse(
                    PROVIDER_ID,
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
    private static final MockMultipartFile VIDEO =
            new MockMultipartFile("file", "a.mp4", "video/mp4", new byte[] {1});

    private Fake<VideoProviderService> providers;
    private Fake<VideoService> videos;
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
                                                PROVIDER_ID,
                                                "DAILYMOTION",
                                                EntityStatus.ACTIVE,
                                                "UP",
                                                0,
                                                null,
                                                null,
                                                3)))
                        .returns("updateProvider", PROVIDER)
                        .returns(
                                "testProvider",
                                new ProviderTestResponse(true, "http_200", PROVIDER));
        videos =
                Fake.of(VideoService.class)
                        .returns(
                                "preview",
                                new ValidationResponse(
                                        true,
                                        "DAILYMOTION",
                                        "x8abcde",
                                        "https://www.dailymotion.com/embed/video/x8abcde",
                                        "https://www.dailymotion.com/video/x8abcde",
                                        true,
                                        "Video found on Dailymotion",
                                        90,
                                        "Trailer",
                                        "https://s1.dmcdn.net/v/x/x720"))
                        .returns(
                                "upload",
                                new UploadedVideo(
                                        "DAILYMOTION",
                                        "https://www.dailymotion.com/video/x8abcde",
                                        "https://www.dailymotion.com/embed/video/x8abcde",
                                        "x8abcde"));
        mvc =
                Mvc.of(
                        new VideoProviderController(providers.build()),
                        new VideoController(videos.build()));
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
                mvc.perform(get(ADMIN + "/providers/" + PROVIDER_ID))
                        .andReturn()
                        .getResponse()
                        .getStatus());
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
                                        put(ADMIN + "/providers/" + PROVIDER_ID),
                                        "{\"status\":\"INACTIVE\",\"priority\":5,\"allowed_origins\":[\"https://tube.example.org\"]}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        var test =
                mvc.perform(post(ADMIN + "/providers/" + PROVIDER_ID + "/test"))
                        .andReturn()
                        .getResponse();
        assertEquals(200, test.getStatus());
        assertTrue(Mvc.body(test).path("data").path("ok").asBoolean());
    }

    @Test
    void providerUpdateValidation() throws Exception {
        var response =
                mvc.perform(
                                Mvc.json(
                                        put(ADMIN + "/providers/" + PROVIDER_ID),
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
                missing.perform(get(ADMIN + "/providers/" + MISSING_ID))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                400,
                mvc.perform(get(ADMIN + "/providers/not-a-uuid"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
    }

    @Test
    void previewVideoByPostAndGet() throws Exception {
        var postOk =
                mvc.perform(
                                Mvc.json(
                                        post(ADMIN + "/videos/preview"),
                                        "{\"provider\":\"DAILYMOTION\",\"url\":\"x8abcde\",\"check\":true}"))
                        .andReturn()
                        .getResponse();
        assertEquals(200, postOk.getStatus());
        assertTrue(Mvc.body(postOk).path("data").path("valid").asBoolean());
        assertEquals(
                "https://www.dailymotion.com/embed/video/x8abcde",
                Mvc.body(postOk).path("data").path("embed_url").asText());

        var getOk =
                mvc.perform(
                                get(ADMIN + "/videos/preview")
                                        .param("provider", "DAILYMOTION")
                                        .param("url", "x8abcde"))
                        .andReturn()
                        .getResponse();
        assertEquals(200, getOk.getStatus());
        assertTrue(Mvc.body(getOk).path("data").path("valid").asBoolean());

        var invalid =
                mvc.perform(
                                Mvc.json(
                                        post(ADMIN + "/videos/preview"),
                                        "{\"provider\":\"\",\"url\":\"\"}"))
                        .andReturn()
                        .getResponse();
        assertEquals(400, invalid.getStatus());
        assertTrue(Mvc.body(invalid).path("data").path("fields").has("url"));
    }

    @Test
    void uploadSubmitsTheVideoToTheProvider() throws Exception {
        var response =
                mvc.perform(
                                multipart(ADMIN + "/videos/upload")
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
        assertEquals(
                "https://www.dailymotion.com/embed/video/x8abcde",
                Mvc.body(response).path("data").path("embed_url").asText());
        var request = (UploadRequest) videos.argsOf(videos.calls().size() - 1)[0];
        assertTrue(request.isPublicAccess());
        assertEquals("Trailer", request.getTitle());
    }

    @Test
    void uploadValidatesAndMapsServiceErrors() throws Exception {
        var failing =
                Mvc.of(
                        new VideoController(
                                Fake.of(VideoService.class)
                                        .on(
                                                "upload",
                                                args -> {
                                                    throw new ResponseStatusException(
                                                            HttpStatus.CONFLICT,
                                                            "Upload is unavailable for this"
                                                                    + " provider");
                                                })
                                        .build()));
        var base = ADMIN + "/videos/upload";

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
