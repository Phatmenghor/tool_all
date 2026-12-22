package com.movie.features.video;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.exception.ApiException;
import com.movie.features.middleware.providers.component.DailymotionClient;
import com.movie.features.middleware.providers.component.PeerTubeClient;
import com.movie.features.middleware.providers.component.VideoProviderHttp;
import com.movie.features.middleware.providers.service.impl.VideoProviderIntegrationImpl;
import com.movie.features.video.component.ApprovedOrigins;
import com.movie.features.video.component.ProviderHealthMonitor;
import com.movie.features.video.dto.request.ProviderUpdate;
import com.movie.features.video.dto.request.Validate;
import com.movie.features.video.mapper.VideoMapper;
import com.movie.features.video.mapper.VideoResponseAssembler;
import com.movie.features.video.repository.VideoQueries;
import com.movie.features.video.repository.VideoRepository;
import com.movie.features.video.service.impl.VideoProviderServiceImpl;
import com.movie.features.video.service.impl.VideoServiceImpl;
import com.movie.shared.enums.EntityStatus;
import com.movie.support.Fake;
import com.movie.support.Props;
import com.movie.support.VideoFixtures;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mapstruct.factory.Mappers;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.URI;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

/** Providers, health probes, and video preview/validation. */
class VideoServiceTest {
    private static final String DM_EMBED = "https://www.dailymotion.com/embed/video/x8abcde";
    private static final UUID DM_ID = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID PT_ID = UUID.fromString("20000000-0000-0000-0000-000000000002");
    private static final UUID RB_ID = UUID.fromString("30000000-0000-0000-0000-000000000003");
    private static final UUID MISSING_ID = UUID.fromString("99999999-9999-9999-9999-999999999999");

    private final List<String> calls = new ArrayList<>();
    private final Map<UUID, Map<String, Object>> providers = new HashMap<>();
    private String peertubeOrigins = "";
    private int failureCount;
    private boolean uploadConfigured;
    private VideoProviderHttp.Response httpResponse = new VideoProviderHttp.Response(200, "{}");
    private Exception httpFailure;
    private final List<URI> requested = new ArrayList<>();

    private VideoProviderServiceImpl providerService;
    private VideoServiceImpl videoService;

    private final VideoProviderHttp http =
            new VideoProviderHttp(new ObjectMapper(), Props.video()) {
                @Override
                public int status(URI uri, boolean checkAddress)
                        throws IOException, InterruptedException {
                    return get(uri, checkAddress).getStatusCode();
                }

                @Override
                public Response get(URI uri, boolean checkAddress)
                        throws IOException, InterruptedException {
                    requested.add(uri);
                    if (httpFailure instanceof IOException io) throw io;
                    if (httpFailure instanceof RuntimeException re) throw re;
                    return httpResponse;
                }
            };

    @BeforeEach
    void setUp() {
        providers.put(DM_ID, VideoFixtures.provider(DM_ID, "DAILYMOTION", "{}"));
        providers.put(
                PT_ID,
                VideoFixtures.provider(
                        PT_ID, "PEERTUBE", "{\"allowed_origins\":[\"https://tube.example.org\"]}"));
        providers.put(RB_ID, VideoFixtures.provider(RB_ID, "RUMBLE", "{}"));
        configureServices("", "");
    }

    private void configureServices(String playerId, String instanceUrl) {
        var queries =
                Fake.of(VideoQueries.class)
                        .on("providers", args -> new ArrayList<>(providers.values()))
                        .on("provider", args -> providers.get(args[0]))
                        .on("approvedOrigins", args -> peertubeOrigins)
                        .on("health", args -> List.of(healthRow()))
                        .on(
                                "updateProvider",
                                args ->
                                        calls.add(
                                                "updateProvider:"
                                                        + Arrays.toString(args)))
                        .on("updateConnection", args -> calls.add("connection:" + args[1]))
                        .on(
                                "saveHealth",
                                args -> {
                                    String outcome = (String) args[1];
                                    boolean failed = outcome.equals("FAILED");
                                    int failures = failed ? failureCount + 1 : 0;
                                    String health =
                                            failed
                                                    ? failures >= (int) args[2]
                                                            ? "DOWN"
                                                            : "DEGRADED"
                                                    : outcome;
                                    return calls.add(
                                            "health:" + health + ":" + failures + ":" + args[3]);
                                })
                        .on("exists", args -> true)
                        .on("findAll", args -> List.of())
                        .build();
        var properties =
                Props.video(
                        Props.dailymotion("id", "secret", playerId, "profile"),
                        Props.peertube(instanceUrl, "", "token", 3),
                        Props.playback(500, 9),
                        Props.upload(-1));
        var repository = new VideoRepository(queries);
        var origins = new ApprovedOrigins(queries, properties, new ObjectMapper());
        var json = new ObjectMapper();
        var integration =
                new VideoProviderIntegrationImpl(
                        new DailymotionClient(http, json, properties),
                        new PeerTubeClient(http, json, properties),
                        http,
                        properties) {
                    @Override
                    public boolean uploadConfigured(String provider) {
                        return uploadConfigured;
                    }
                };
        var mapper = Mappers.getMapper(VideoMapper.class);
        var responses = new VideoResponseAssembler(mapper, json, origins, integration);
        providerService =
                new VideoProviderServiceImpl(
                        repository,
                        responses,
                        new ProviderHealthMonitor(
                                queries, repository, integration, origins, properties),
                        origins);
        videoService = new VideoServiceImpl(null, integration, origins, responses);
    }

    private static Map<String, Object> healthRow() {
        var row = new HashMap<String, Object>();
        row.put("provider_id", DM_ID);
        row.put("provider_code", "DAILYMOTION");
        row.put("status", "ACTIVE");
        row.put("health_status", "UP");
        row.put("failure_count", 0L);
        row.put("last_error_code", null);
        row.put("last_checked_at", null);
        row.put("movies", 3L);
        return row;
    }

    private static void assertStatus(int status, Executable call) {
        assertEquals(
                status, assertThrows(ResponseStatusException.class, call).getStatusCode().value());
    }

    // ----- providers -----

    @Test
    void providersAreEnrichedWithCapabilitiesAndOrigins() {
        peertubeOrigins = "https://other.example.org";
        uploadConfigured = true;

        var list = providerService.providers();

        assertEquals(3, list.size());
        var peertube =
                list.stream()
                        .filter(p -> p.getProvider_code().equals("PEERTUBE"))
                        .findFirst()
                        .orElseThrow();
        assertEquals(List.of("https://other.example.org"), peertube.getAllowed_origins());
        assertEquals("embed_api", peertube.getCapabilities().getPlayer_events());
        assertTrue(peertube.getCapabilities().isSeek_resume());
        assertTrue(peertube.isAuto_upload_available());
        assertTrue(peertube.isAccount_configured());
        assertEquals(1, peertube.getConfig_keys());
        var dailymotion =
                list.stream()
                        .filter(p -> p.getProvider_code().equals("DAILYMOTION"))
                        .findFirst()
                        .orElseThrow();
        assertTrue(dailymotion.isAccount_configured());
        assertEquals(
                "iframe_postmessage_unverified", dailymotion.getCapabilities().getPlayer_events());
        assertNull(dailymotion.getAllowed_origins());
    }

    @Test
    void getProviderOrNotFound() {
        assertEquals("RUMBLE", providerService.getProvider(RB_ID).getProvider_code());
        assertEquals(
                "none", providerService.getProvider(RB_ID).getCapabilities().getPlayer_events());
        assertStatus(404, () -> providerService.getProvider(MISSING_ID));
    }

    @Test
    void healthMapsRows() {
        var health = providerService.health();

        assertEquals(1, health.size());
        assertEquals(DM_ID, health.getFirst().getProvider_id());
        assertEquals(3, health.getFirst().getMovies());
    }

    @Test
    void updateProviderNormalisesOriginsAndSavesTheChange() {
        var update =
                new ProviderUpdate(
                        EntityStatus.INACTIVE,
                        5,
                        "Tube",
                        true,
                        List.of("HTTPS://Tube.Example.org/", "https://tube.example.org"));

        var result = providerService.updateProvider(PT_ID, update);

        assertEquals("PEERTUBE", result.getProvider_code());
        var saved = calls.getFirst();
        assertTrue(saved.contains("\"allowed_origins\":[\"https://tube.example.org\"]"), saved);
        assertTrue(saved.startsWith("updateProvider:[" + PT_ID + ", INACTIVE, 5, Tube, true,"));
    }

    @Test
    void updateProviderRejectsInvalidChanges() {
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                PT_ID, new ProviderUpdate(null, 0, null, null, null)));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                PT_ID, new ProviderUpdate(null, 1001, null, null, null)));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                PT_ID, new ProviderUpdate(null, null, "", null, null)));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                PT_ID,
                                new ProviderUpdate(null, null, "n".repeat(51), null, null)));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                DM_ID,
                                new ProviderUpdate(
                                        null, null, null, null, List.of("https://a.example.org"))));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                PT_ID,
                                new ProviderUpdate(
                                        null,
                                        null,
                                        null,
                                        null,
                                        IntStream.range(0, 21)
                                                .mapToObj(i -> "https://t" + i + ".example.org")
                                                .toList())));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                PT_ID,
                                new ProviderUpdate(
                                        null,
                                        null,
                                        null,
                                        null,
                                        List.of("http://insecure.example.org"))));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                PT_ID,
                                new ProviderUpdate(
                                        null, null, null, null, List.of("https://127.0.0.1"))));
        assertStatus(
                404,
                () ->
                        providerService.updateProvider(
                                MISSING_ID,
                                new ProviderUpdate(EntityStatus.ACTIVE, null, null, null, null)));
        assertTrue(calls.isEmpty());
    }

    // ----- provider tests and health -----

    @Test
    void testProviderRecordsAnUpProvider() {
        var result = providerService.testProvider(DM_ID);

        assertTrue(result.isOk());
        assertEquals("http_200", result.getCode());
        assertTrue(calls.contains("health:UP:0:null"));
        assertTrue(calls.contains("connection:OK"));
        assertEquals("https://api.dailymotion.com/videos?limit=1", requested.getFirst().toString());
    }

    @Test
    void failedProbesDegradeThenMarkTheProviderDown() {
        httpResponse = new VideoProviderHttp.Response(503, "");

        providerService.testProvider(DM_ID);
        failureCount = 2;
        providerService.testProvider(DM_ID);

        assertTrue(calls.contains("health:DEGRADED:1:http_503"));
        assertTrue(calls.contains("health:DOWN:3:http_503"));
        assertTrue(calls.contains("connection:FAILED"));
    }

    @Test
    void probeFailuresAreClassified() {
        httpFailure = new IOException("boom");
        assertEquals("unreachable", providerService.testProvider(DM_ID).getCode());

        httpFailure = ApiException.badRequest("Blocked address");
        assertEquals("blocked_address", providerService.testProvider(DM_ID).getCode());
    }

    @Test
    void rumbleIsUpForAnythingBelow500() {
        httpResponse = new VideoProviderHttp.Response(403, "");

        assertTrue(providerService.testProvider(RB_ID).isOk());
        assertEquals("https://rumble.com/", requested.getFirst().toString());
    }

    @Test
    void peertubeProbeUsesApprovedOriginsAndHandlesNone() {
        peertubeOrigins = "https://tube.example.org";
        var result = providerService.testProvider(PT_ID);
        assertTrue(result.isOk());
        assertEquals("https://tube.example.org/api/v1/config", requested.getFirst().toString());

        peertubeOrigins = "";
        configureServices("", "");
        assertEquals("no_instance_configured", providerService.testProvider(PT_ID).getCode());
        assertTrue(calls.contains("health:UNKNOWN:0:no_instance_configured"));
    }

    @Test
    void peertubeInstanceUrlFromConfigurationIsApproved() {
        configureServices("", "https://env.example.org");

        providerService.testProvider(PT_ID);

        assertEquals("https://env.example.org/api/v1/config", requested.getFirst().toString());
    }

    // ----- preview -----

    @Test
    void previewNormalisesTheUrlWithoutARemoteCheck() {
        var result =
                videoService.preview(new Validate("DAILYMOTION", "https://dai.ly/x8abcde", null));

        assertTrue(result.isValid());
        assertEquals("x8abcde", result.getExternal_video_id());
        assertEquals(DM_EMBED, result.getEmbed_url());
        assertNull(result.getVerified());
        assertTrue(requested.isEmpty());
    }

    @Test
    void previewUsesThePlayerIdWhenConfigured() {
        configureServices("p123", "");

        var result = videoService.preview(new Validate("DAILYMOTION", "x8abcde", false));

        assertEquals(
                "https://geo.dailymotion.com/player/p123.html?video=x8abcde",
                result.getEmbed_url());
    }

    @Test
    void previewRejectsUnsupportedInput() {
        assertStatus(
                400,
                () ->
                        videoService.preview(
                                new Validate(
                                        "DAILYMOTION",
                                        "https://evil.example/video/x8abcde",
                                        null)));
        assertStatus(400, () -> videoService.preview(new Validate("VIMEO", "abc", null)));
    }

    @Test
    void previewChecksDailymotionMetadata() {
        httpResponse =
                new VideoProviderHttp.Response(
                        200,
                        "{\"title\":\"Trailer\",\"duration\":90,\"allow_embed\":true,\"status\":\"published\",\"thumbnail_720_url\":\"https://s1.dmcdn.net/v/x/x720\"}");

        var result = videoService.preview(new Validate("DAILYMOTION", "x8abcde", true));

        assertTrue(result.getVerified());
        assertEquals(90, result.getDuration_seconds());
        assertEquals("Trailer", result.getTitle());
        assertEquals("https://s1.dmcdn.net/v/x/x720", result.getThumbnail_url());
        assertEquals("Video found on Dailymotion", result.getMessage());
    }

    @Test
    void previewReportsUnreachableAndUnembeddableVideos() {
        httpResponse =
                new VideoProviderHttp.Response(
                        200, "{\"allow_embed\":false,\"status\":\"published\"}");
        assertFalse(
                videoService.preview(new Validate("DAILYMOTION", "x8abcde", true)).getVerified());

        httpResponse = new VideoProviderHttp.Response(404, "");
        assertEquals(
                "Dailymotion reports this video does not exist",
                videoService.preview(new Validate("DAILYMOTION", "x8abcde", true)).getMessage());

        httpFailure = new IOException("down");
        var unreachable = videoService.preview(new Validate("DAILYMOTION", "x8abcde", true));
        assertNull(unreachable.getVerified());
        assertEquals("Provider could not be reached for verification", unreachable.getMessage());
    }

    @Test
    void previewChecksPeerTubeAndRumble() {
        peertubeOrigins = "https://tube.example.org";
        httpResponse =
                new VideoProviderHttp.Response(
                        200,
                        "{\"shortUUID\":\"abcdefgh1234\",\"name\":\"Clip\",\"duration\":12,\"previewPath\":\"/lazy-static/previews/clip.jpg\"}");
        var peertube =
                videoService.preview(
                        new Validate("PEERTUBE", "https://tube.example.org/w/abcdefgh1234", true));
        assertTrue(peertube.getVerified());
        assertEquals("Clip", peertube.getTitle());
        assertEquals(
                "https://tube.example.org/lazy-static/previews/clip.jpg",
                peertube.getThumbnail_url());
        assertEquals(
                "https://tube.example.org/api/v1/videos/abcdefgh1234",
                requested.getLast().toString());

        var rumble = videoService.preview(new Validate("RUMBLE", "v5abc12", true));
        assertNull(rumble.getVerified());
        assertTrue(rumble.getMessage().startsWith("Rumble has no verified"));
    }
}
