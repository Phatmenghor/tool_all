package com.movie.features.video;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.config.VideoIntegrationProperties;
import com.movie.config.VideoIntegrationProperties.Dailymotion;
import com.movie.config.VideoIntegrationProperties.PeerTube;
import com.movie.features.masterdata.repository.MovieRepository;
import com.movie.features.middleware.providers.component.DailymotionClient;
import com.movie.features.middleware.providers.component.PeerTubeClient;
import com.movie.features.middleware.providers.component.VideoProviderHttp;
import com.movie.features.middleware.providers.service.impl.VideoProviderIntegrationImpl;
import com.movie.features.video.component.SourceVideoUpload;
import com.movie.features.video.dto.request.UploadRequest;
import com.movie.features.video.repository.VideoQueries;
import com.movie.features.video.repository.VideoRepository;
import com.movie.support.Fake;
import com.movie.support.Props;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.boot.autoconfigure.web.servlet.MultipartProperties;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.util.unit.DataSize;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpRequest;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Provider upload rules: configuration, validation and the Dailymotion and PeerTube flows. */
class SourceVideoUploadTest {
    private static final String PEERTUBE_UUID = "123e4567-e89b-12d3-a456-426614174000";
    private static final MockMultipartFile VIDEO =
            new MockMultipartFile("file", "a.mp4", "video/mp4", new byte[] {1, 2, 3});

    private final List<String> steps = new ArrayList<>();
    private boolean uploadEnabled = true;
    private boolean movieExists = true;

    private final VideoProviderHttp http =
            new VideoProviderHttp(new ObjectMapper(), Props.video()) {
                private final ObjectMapper json = new ObjectMapper();

                private JsonNode node(String text) throws IOException {
                    return json.readTree(text);
                }

                @Override
                public JsonNode postForm(URI uri, String body) throws IOException {
                    steps.add("token");
                    return node("{\"access_token\":\"tok\"}");
                }

                @Override
                public JsonNode post(URI uri, String token) throws IOException {
                    steps.add("session");
                    return node("{\"upload_url\":\"https://upload.dailymotion.com/x\"}");
                }

                @Override
                public URI dailymotionUploadUri(String value) {
                    return URI.create(value);
                }

                @Override
                public HttpRequest multipart(
                        URI uri,
                        Map<String, String> fields,
                        String part,
                        org.springframework.web.multipart.MultipartFile file,
                        String token) {
                    steps.add("multipart:" + part);
                    return HttpRequest.newBuilder(uri).build();
                }

                @Override
                public JsonNode sendExternalUpload(HttpRequest request) throws IOException {
                    steps.add("send");
                    return request.uri().getHost().equals("upload.dailymotion.com")
                            ? node("{\"url\":\"https://upload.dailymotion.com/file.mp4\"}")
                            : node("{\"video\":{\"uuid\":\"" + PEERTUBE_UUID + "\"}}");
                }

                @Override
                public JsonNode postJson(URI uri, String token, Map<String, ?> body)
                        throws IOException {
                    steps.add("create");
                    return node("{\"video_id\":\"x9zzzzz\"}");
                }
            };

    private SourceVideoUpload service(Dailymotion dailymotion, PeerTube peertube, long maxBytes) {
        var queries = Fake.of(VideoQueries.class).on("exists", args -> uploadEnabled).build();
        var movies =
                Fake.of(MovieRepository.class)
                        .on("existsByMovieIdAndIsDeletedFalse", args -> movieExists)
                        .build();
        var multipart = new MultipartProperties();
        multipart.setMaxFileSize(DataSize.ofMegabytes(10));
        var properties =
                Props.video(
                        dailymotion, peertube, Props.playback(15000, 1), Props.upload(maxBytes));
        return new SourceVideoUpload(
                new VideoRepository(queries, movies),
                multipart,
                properties,
                integration(properties, http));
    }

    private static VideoProviderIntegrationImpl integration(
            VideoIntegrationProperties properties, VideoProviderHttp http) {
        var json = new ObjectMapper();
        return new VideoProviderIntegrationImpl(
                new DailymotionClient(http, json, properties),
                new PeerTubeClient(http, json, properties),
                http,
                properties);
    }

    private VideoProviderIntegrationImpl integration(Dailymotion dailymotion, PeerTube peerTube) {
        return integration(
                Props.video(dailymotion, peerTube, Props.playback(15000, 1), Props.upload(-1)),
                http);
    }

    private SourceVideoUpload configured() {
        return service(
                Props.dailymotion("id", "secret", "", "profile1"),
                Props.peertube("https://tube.example.org", "", "token", 2),
                -1);
    }

    private static UploadRequest request(String provider, String title, MockMultipartFile file) {
        return new UploadRequest(provider, title, true, false, file);
    }

    private static void assertStatus(int status, Executable call) {
        assertEquals(
                status, assertThrows(ResponseStatusException.class, call).getStatusCode().value());
    }

    @Test
    void configurationIsPerProvider() {
        var service =
                integration(
                        Props.dailymotion("id", "secret", "", "profile1"),
                        Props.peertube("https://tube.example.org", "", "token", 2));
        assertTrue(service.uploadConfigured("DAILYMOTION"));
        assertTrue(service.uploadConfigured("PEERTUBE"));
        assertFalse(service.uploadConfigured("RUMBLE"));
        var unconfigured = Props.peertube("", "", "", 0);
        assertFalse(
                integration(Props.dailymotion("", "", "", ""), unconfigured)
                        .uploadConfigured("DAILYMOTION"));
        assertFalse(
                integration(Props.dailymotion("id", "secret", "", "bad profile!"), unconfigured)
                        .uploadConfigured("DAILYMOTION"));
        assertFalse(
                integration(
                                Props.dailymotion("", "", "", ""),
                                Props.peertube("https://t.example.org", "", "token", 0))
                        .uploadConfigured("PEERTUBE"));
    }

    @Test
    void uploadToDailymotionRunsTheFullFlow() {
        var uploaded = configured().upload(7, request("DAILYMOTION", "Trailer", VIDEO));

        assertEquals("DAILYMOTION", uploaded.getProvider());
        assertEquals("https://www.dailymotion.com/video/x9zzzzz", uploaded.getUrl());
        assertEquals(List.of("token", "session", "multipart:file", "send", "create"), steps);
    }

    @Test
    void uploadToPeerTubeReturnsTheWatchUrl() {
        var uploaded = configured().upload(7, request("PEERTUBE", "Trailer", VIDEO));

        assertEquals("PEERTUBE", uploaded.getProvider());
        assertEquals("https://tube.example.org/w/" + PEERTUBE_UUID, uploaded.getUrl());
        assertEquals(List.of("multipart:videofile", "send"), steps);
    }

    @Test
    void uploadIsUnavailableWhenUnconfiguredOrDisabled() {
        assertStatus(409, () -> configured().upload(7, request("RUMBLE", "T", VIDEO)));
        assertStatus(
                409,
                () ->
                        service(
                                        Props.dailymotion("", "", "", ""),
                                        Props.peertube("", "", "", 0),
                                        -1)
                                .upload(7, request("DAILYMOTION", "T", VIDEO)));
        uploadEnabled = false;
        assertStatus(409, () -> configured().upload(7, request("DAILYMOTION", "T", VIDEO)));
        assertTrue(steps.isEmpty());
    }

    @Test
    void uploadRequiresAnExistingMovie() {
        movieExists = false;

        assertStatus(404, () -> configured().upload(7, request("DAILYMOTION", "T", VIDEO)));
    }

    @Test
    void uploadChecksTitleFormatAndSize() {
        assertStatus(400, () -> configured().upload(7, request("DAILYMOTION", " ", VIDEO)));
        assertStatus(
                400, () -> configured().upload(7, request("DAILYMOTION", "t".repeat(121), VIDEO)));
        assertStatus(
                400,
                () ->
                        configured()
                                .upload(
                                        7,
                                        request(
                                                "DAILYMOTION",
                                                "T",
                                                new MockMultipartFile(
                                                        "file",
                                                        "a.txt",
                                                        "text/plain",
                                                        new byte[] {1}))));
        assertStatus(
                400,
                () ->
                        configured()
                                .upload(
                                        7,
                                        request(
                                                "DAILYMOTION",
                                                "T",
                                                new MockMultipartFile(
                                                        "file",
                                                        "a.mp4",
                                                        "video/mp4",
                                                        new byte[0]))));
        var small =
                service(
                        Props.dailymotion("id", "secret", "", "profile1"),
                        Props.peertube("", "", "", 0),
                        2);
        assertStatus(400, () -> small.upload(7, request("DAILYMOTION", "T", VIDEO)));
        assertTrue(steps.isEmpty());
    }

    @Test
    void remoteFailuresBecomeBadGateway() {
        var failing =
                new VideoProviderHttp(new ObjectMapper(), Props.video()) {
                    @Override
                    public JsonNode postForm(URI uri, String body) throws IOException {
                        throw new IOException("network down");
                    }
                };
        var queries = Fake.of(VideoQueries.class).returns("exists", true).build();
        var movies =
                Fake.of(MovieRepository.class)
                        .returns("existsByMovieIdAndIsDeletedFalse", true)
                        .build();
        var properties =
                Props.video(
                        Props.dailymotion("id", "secret", "", "profile1"),
                        Props.peertube("", "", "", 0),
                        Props.playback(15000, 1),
                        Props.upload(-1));
        var service =
                new SourceVideoUpload(
                        new VideoRepository(queries, movies),
                        new MultipartProperties(),
                        properties,
                        integration(properties, failing));

        assertStatus(502, () -> service.upload(7, request("DAILYMOTION", "T", VIDEO)));
    }
}
