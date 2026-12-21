package com.movie.features.video;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.features.masterdata.models.Movie;
import com.movie.features.masterdata.repository.MovieRepository;
import com.movie.features.middleware.files.service.FileService;
import com.movie.features.middleware.providers.component.DailymotionClient;
import com.movie.features.middleware.providers.component.PeerTubeClient;
import com.movie.features.middleware.providers.component.VideoProviderHttp;
import com.movie.features.middleware.providers.service.impl.VideoProviderIntegrationImpl;
import com.movie.features.video.component.ApprovedOrigins;
import com.movie.features.video.component.ProviderHealthMonitor;
import com.movie.features.video.dto.request.PlaybackEvent;
import com.movie.features.video.dto.request.ProviderUpdate;
import com.movie.features.video.dto.request.SourceArtwork;
import com.movie.features.video.dto.request.SourceInput;
import com.movie.features.video.dto.request.SourceUpdate;
import com.movie.features.video.dto.request.Validate;
import com.movie.features.video.mapper.VideoMapper;
import com.movie.features.video.mapper.VideoResponseAssembler;
import com.movie.features.video.models.VideoProvider;
import com.movie.features.video.models.VideoSource;
import com.movie.features.video.repository.VideoQueries;
import com.movie.features.video.repository.VideoRepository;
import com.movie.features.video.repository.VideoSourceRepository;
import com.movie.features.video.service.impl.VideoPlaybackServiceImpl;
import com.movie.features.video.service.impl.VideoProviderServiceImpl;
import com.movie.features.video.service.impl.VideoSourceServiceImpl;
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
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Providers, health probes, source CRUD and verification, public playback and events. */
class VideoServiceTest {
    private static final String DM_EMBED = "https://www.dailymotion.com/embed/video/x8abcde";

    private final List<String> calls = new ArrayList<>();
    private final Map<Long, Map<String, Object>> providers = new HashMap<>();
    private final Map<Long, VideoSource> sources = new HashMap<>();
    private final List<Long> movies = new ArrayList<>(List.of(7L));
    private String peertubeOrigins = "";
    private int failureCount;
    private int stored = 1;
    private boolean sourceExists;
    private boolean uploadConfigured;
    private VideoProviderHttp.Response httpResponse = new VideoProviderHttp.Response(200, "{}");
    private Exception httpFailure;
    private final List<URI> requested = new ArrayList<>();

    private VideoProviderServiceImpl providerService;
    private VideoSourceServiceImpl sourceService;
    private VideoPlaybackServiceImpl playbackService;
    private final List<String> retiredArtwork = new ArrayList<>();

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
        providers.put(1L, VideoFixtures.provider(1, "DAILYMOTION", "{}"));
        providers.put(
                2L,
                VideoFixtures.provider(
                        2, "PEERTUBE", "{\"allowed_origins\":[\"https://tube.example.org\"]}"));
        providers.put(3L, VideoFixtures.provider(3, "RUMBLE", "{}"));
        sources.put(5L, VideoFixtures.source(5, 7, "DAILYMOTION"));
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
                                                        + java.util.Arrays.toString(args)))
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
                        .on("publicSources", args -> List.of(publicRow()))
                        .on(
                                "findByProviderCode",
                                args -> java.util.Optional.of(providerEntity((String) args[0])))
                        .on("storePlayback", args -> stored)
                        .on("exists", args -> true)
                        .on("findAll", args -> List.of())
                        .build();
        var movieRepository =
                Fake.of(MovieRepository.class)
                        .on("existsByMovieIdAndIsDeletedFalse", args -> movies.contains(args[0]))
                        .on(
                                "findByMovieIdAndIsDeletedFalse",
                                args -> {
                                    Long movieId = (Long) args[0];
                                    if (!movies.contains(movieId)) return Optional.empty();
                                    var movie = new Movie();
                                    movie.setMovieId(movieId);
                                    return Optional.of(movie);
                                })
                        .build();
        var sourceRepository =
                Fake.of(VideoSourceRepository.class)
                        .on(
                                "findForMovie",
                                args ->
                                        args.length == 1
                                                ? sources.values().stream()
                                                        .filter(
                                                                source ->
                                                                        source.getMovie()
                                                                                .getMovieId()
                                                                                .equals(args[0]))
                                                        .toList()
                                                : findSource((Long) args[0], (Long) args[1]))
                        .on("lockForMovie", args -> findSource((Long) args[0], (Long) args[1]))
                        .on("existsByMovieMovieIdAndEmbedUrl", args -> sourceExists)
                        .on(
                                "saveAndFlush",
                                args -> {
                                    var source = (VideoSource) args[0];
                                    source.setSourceId(6L);
                                    sources.put(source.getSourceId(), source);
                                    return source;
                                })
                        .on(
                                "saveVerification",
                                args -> {
                                    var source =
                                            sources.values().stream()
                                                    .filter(value -> value.getId().equals(args[0]))
                                                    .findFirst()
                                                    .orElseThrow();
                                    if (args[1] != null)
                                        source.setStatus((VideoSource.Status) args[1]);
                                    if (args[2] != null)
                                        source.setDurationSeconds((Integer) args[2]);
                                    source.setLastCheckedAt((java.time.Instant) args[3]);
                                    return 1;
                                })
                        .on("delete", args -> sources.remove(((VideoSource) args[0]).getSourceId()))
                        .build();
        var properties =
                Props.video(
                        Props.dailymotion("id", "secret", playerId, "profile"),
                        Props.peertube(instanceUrl, "", "token", 3),
                        Props.playback(500, 9),
                        Props.upload(-1));
        var repository = new VideoRepository(queries, movieRepository);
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
        var files =
                Fake.of(FileService.class)
                        .on("asset", args -> ((String) args[0]).isBlank() ? null : args[0])
                        .on(
                                "deleteReplacedPath",
                                args -> retiredArtwork.add(args[0] + "->" + args[1]))
                        .build();
        sourceService =
                new VideoSourceServiceImpl(
                        repository,
                        sourceRepository,
                        mapper,
                        responses,
                        integration,
                        origins,
                        files,
                        null);
        playbackService = new VideoPlaybackServiceImpl(repository, responses, properties);
    }

    private Optional<VideoSource> findSource(long movieId, long sourceId) {
        return Optional.ofNullable(sources.get(sourceId))
                .filter(source -> source.getMovie().getMovieId() == movieId);
    }

    private static VideoProvider providerEntity(String code) {
        var provider = new VideoProvider();
        provider.setProviderId(code.equals("DAILYMOTION") ? 1L : 2L);
        provider.setProviderCode(code);
        provider.setDisplayName("Provider " + code);
        provider.setPriority(20);
        return provider;
    }

    private static Map<String, Object> healthRow() {
        var row = new HashMap<String, Object>();
        row.put("provider_id", 1L);
        row.put("provider_code", "DAILYMOTION");
        row.put("enabled", true);
        row.put("health_status", "UP");
        row.put("failure_count", 0L);
        row.put("last_error_code", null);
        row.put("last_checked_at", null);
        row.put("sources", 3L);
        row.put("broken_sources", 1L);
        return row;
    }

    private static Map<String, Object> publicRow() {
        var row = new HashMap<String, Object>();
        row.put("id", 5L);
        row.put("provider", "DAILYMOTION");
        row.put("display_name", "Main");
        row.put("embed_url", DM_EMBED);
        row.put("external_video_id", "x8abcde");
        row.put("priority", 10);
        row.put("duration_seconds", null);
        row.put("health", "UP");
        return row;
    }

    private static void assertStatus(int status, Executable call) {
        assertEquals(
                status, assertThrows(ResponseStatusException.class, call).getStatusCode().value());
    }

    private static PlaybackEvent event(Long movie, Long source, String type, String code) {
        return new PlaybackEvent(movie, source, type, code);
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
        assertEquals("RUMBLE", providerService.getProvider(3).getProvider_code());
        assertEquals("none", providerService.getProvider(3).getCapabilities().getPlayer_events());
        assertStatus(404, () -> providerService.getProvider(99));
    }

    @Test
    void healthMapsRows() {
        var health = providerService.health();

        assertEquals(1, health.size());
        assertEquals(3, health.getFirst().getSources());
        assertEquals(1, health.getFirst().getBroken_sources());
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

        var result = providerService.updateProvider(2, update);

        assertEquals("PEERTUBE", result.getProvider_code());
        var saved = calls.getFirst();
        assertTrue(saved.contains("\"allowed_origins\":[\"https://tube.example.org\"]"), saved);
        assertTrue(saved.startsWith("updateProvider:[2, INACTIVE, 5, Tube, true,"));
    }

    @Test
    void updateProviderRejectsInvalidChanges() {
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                2, new ProviderUpdate(null, 0, null, null, null)));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                2, new ProviderUpdate(null, 1001, null, null, null)));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                2, new ProviderUpdate(null, null, "", null, null)));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                2, new ProviderUpdate(null, null, "n".repeat(51), null, null)));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                1,
                                new ProviderUpdate(
                                        null, null, null, null, List.of("https://a.example.org"))));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                2,
                                new ProviderUpdate(
                                        null,
                                        null,
                                        null,
                                        null,
                                        java.util.stream.IntStream.range(0, 21)
                                                .mapToObj(i -> "https://t" + i + ".example.org")
                                                .toList())));
        assertStatus(
                400,
                () ->
                        providerService.updateProvider(
                                2,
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
                                2,
                                new ProviderUpdate(
                                        null, null, null, null, List.of("https://127.0.0.1"))));
        assertStatus(
                404,
                () ->
                        providerService.updateProvider(
                                99,
                                new ProviderUpdate(EntityStatus.ACTIVE, null, null, null, null)));
        assertTrue(calls.isEmpty());
    }

    // ----- provider tests and health -----

    @Test
    void testProviderRecordsAnUpProvider() {
        var result = providerService.testProvider(1);

        assertTrue(result.isOk());
        assertEquals("http_200", result.getCode());
        assertTrue(calls.contains("health:UP:0:null"));
        assertTrue(calls.contains("connection:OK"));
        assertEquals("https://api.dailymotion.com/videos?limit=1", requested.getFirst().toString());
    }

    @Test
    void failedProbesDegradeThenMarkTheProviderDown() {
        httpResponse = new VideoProviderHttp.Response(503, "");

        providerService.testProvider(1);
        failureCount = 2;
        providerService.testProvider(1);

        assertTrue(calls.contains("health:DEGRADED:1:http_503"));
        assertTrue(calls.contains("health:DOWN:3:http_503"));
        assertTrue(calls.contains("connection:FAILED"));
    }

    @Test
    void probeFailuresAreClassified() {
        httpFailure = new IOException("boom");
        assertEquals("unreachable", providerService.testProvider(1).getCode());

        httpFailure = com.movie.exception.ApiException.badRequest("Blocked address");
        assertEquals("blocked_address", providerService.testProvider(1).getCode());
    }

    @Test
    void rumbleIsUpForAnythingBelow500() {
        httpResponse = new VideoProviderHttp.Response(403, "");

        assertTrue(providerService.testProvider(3).isOk());
        assertEquals("https://rumble.com/", requested.getFirst().toString());
    }

    @Test
    void peertubeProbeUsesApprovedOriginsAndHandlesNone() {
        peertubeOrigins = "https://tube.example.org";
        var result = providerService.testProvider(2);
        assertTrue(result.isOk());
        assertEquals("https://tube.example.org/api/v1/config", requested.getFirst().toString());

        peertubeOrigins = "";
        configureServices("", "");
        assertEquals("no_instance_configured", providerService.testProvider(2).getCode());
        assertTrue(calls.contains("health:UNKNOWN:0:no_instance_configured"));
    }

    @Test
    void peertubeInstanceUrlFromConfigurationIsApproved() {
        configureServices("", "https://env.example.org");

        providerService.testProvider(2);

        assertEquals("https://env.example.org/api/v1/config", requested.getFirst().toString());
    }

    // ----- validation -----

    @Test
    void validateNormalisesTheUrlWithoutARemoteCheck() {
        var result =
                sourceService.validate(new Validate("DAILYMOTION", "https://dai.ly/x8abcde", null));

        assertTrue(result.isValid());
        assertEquals("x8abcde", result.getExternal_video_id());
        assertEquals(DM_EMBED, result.getEmbed_url());
        assertNull(result.getVerified());
        assertTrue(requested.isEmpty());
    }

    @Test
    void validateUsesThePlayerIdWhenConfigured() {
        configureServices("p123", "");

        var result = sourceService.validate(new Validate("DAILYMOTION", "x8abcde", false));

        assertEquals(
                "https://geo.dailymotion.com/player/p123.html?video=x8abcde",
                result.getEmbed_url());
    }

    @Test
    void validateRejectsUnsupportedInput() {
        assertStatus(
                400,
                () ->
                        sourceService.validate(
                                new Validate(
                                        "DAILYMOTION",
                                        "https://evil.example/video/x8abcde",
                                        null)));
        assertStatus(400, () -> sourceService.validate(new Validate("VIMEO", "abc", null)));
    }

    @Test
    void validateChecksDailymotionMetadata() {
        httpResponse =
                new VideoProviderHttp.Response(
                        200,
                        "{\"title\":\"Trailer\",\"duration\":90,\"allow_embed\":true,\"status\":\"published\"}");

        var result = sourceService.validate(new Validate("DAILYMOTION", "x8abcde", true));

        assertTrue(result.getVerified());
        assertEquals(90, result.getDuration_seconds());
        assertEquals("Trailer", result.getTitle());
        assertEquals("Video found on Dailymotion", result.getMessage());
    }

    @Test
    void validateReportsUnreachableAndUnembeddableVideos() {
        httpResponse =
                new VideoProviderHttp.Response(
                        200, "{\"allow_embed\":false,\"status\":\"published\"}");
        assertFalse(
                sourceService.validate(new Validate("DAILYMOTION", "x8abcde", true)).getVerified());

        httpResponse = new VideoProviderHttp.Response(404, "");
        assertEquals(
                "Dailymotion reports this video does not exist",
                sourceService.validate(new Validate("DAILYMOTION", "x8abcde", true)).getMessage());

        httpFailure = new IOException("down");
        var unreachable = sourceService.validate(new Validate("DAILYMOTION", "x8abcde", true));
        assertNull(unreachable.getVerified());
        assertEquals("Provider could not be reached for verification", unreachable.getMessage());
    }

    @Test
    void validateChecksPeerTubeAndRumble() {
        peertubeOrigins = "https://tube.example.org";
        httpResponse =
                new VideoProviderHttp.Response(
                        200, "{\"shortUUID\":\"abcdefgh1234\",\"name\":\"Clip\",\"duration\":12}");
        var peertube =
                sourceService.validate(
                        new Validate("PEERTUBE", "https://tube.example.org/w/abcdefgh1234", true));
        assertTrue(peertube.getVerified());
        assertEquals("Clip", peertube.getTitle());
        assertEquals(
                "https://tube.example.org/api/v1/videos/abcdefgh1234",
                requested.getLast().toString());

        var rumble = sourceService.validate(new Validate("RUMBLE", "v5abc12", true));
        assertNull(rumble.getVerified());
        assertTrue(rumble.getMessage().startsWith("Rumble has no verified"));
    }

    // ----- sources -----

    @Test
    void adminSourcesRequireAnExistingMovie() {
        assertEquals(1, sourceService.adminSources(7).size());
        assertStatus(404, () -> sourceService.adminSources(8));
    }

    @Test
    void addSourceStoresTheParsedVideoWithProviderDefaults() {
        var created =
                sourceService.addSource(
                        7,
                        new SourceInput("DAILYMOTION", "https://dai.ly/x8abcde", null, null, null));

        assertEquals("DAILYMOTION", created.getProvider());
        assertEquals(7L, created.getMovie_id());
        assertEquals(1L, created.getProvider_id());
        assertEquals("x8abcde", created.getExternal_video_id());
        assertEquals("https://www.dailymotion.com/video/x8abcde", created.getSource_url());
        assertEquals(DM_EMBED, created.getEmbed_url());
        assertEquals("Provider DAILYMOTION", created.getDisplay_name());
        assertEquals(20, created.getPriority());
        assertTrue(created.isEnabled());
    }

    @Test
    void addSourceHonoursExplicitValues() {
        var created =
                sourceService.addSource(
                        7, new SourceInput("DAILYMOTION", "x8abcde", "Backup", 3, false));

        assertEquals("Backup", created.getDisplay_name());
        assertEquals(3, created.getPriority());
        assertFalse(created.isEnabled());
    }

    @Test
    void addSourceRejectsMissingMoviesDuplicatesAndBadValues() {
        assertStatus(
                404,
                () ->
                        sourceService.addSource(
                                8, new SourceInput("DAILYMOTION", "x8abcde", null, null, null)));
        assertStatus(
                400,
                () ->
                        sourceService.addSource(
                                7, new SourceInput("DAILYMOTION", "nonsense!", null, null, null)));
        assertStatus(
                400,
                () ->
                        sourceService.addSource(
                                7, new SourceInput("DAILYMOTION", "x8abcde", null, 2000, null)));
        assertStatus(
                400,
                () ->
                        sourceService.addSource(
                                7,
                                new SourceInput(
                                        "DAILYMOTION", "x8abcde", "n".repeat(81), null, null)));
        sourceExists = true;
        assertStatus(
                409,
                () ->
                        sourceService.addSource(
                                7, new SourceInput("DAILYMOTION", "x8abcde", null, null, null)));
        assertTrue(calls.isEmpty());
    }

    @Test
    void updateSourceValidatesAndSaves() {
        assertEquals(
                5, sourceService.updateSource(7, 5, new SourceUpdate("New", 2, false)).getId());
        assertEquals("New", sources.get(5L).getDisplayName());
        assertEquals(2, sources.get(5L).getPriority());
        assertFalse(sources.get(5L).isEnabled());
        assertStatus(400, () -> sourceService.updateSource(7, 5, new SourceUpdate("", null, null)));
        assertStatus(
                400,
                () ->
                        sourceService.updateSource(
                                7, 5, new SourceUpdate("n".repeat(81), null, null)));
        assertStatus(400, () -> sourceService.updateSource(7, 5, new SourceUpdate(null, 0, null)));
        assertStatus(404, () -> sourceService.updateSource(7, 99, new SourceUpdate(null, 1, null)));
    }

    @Test
    void verifySourceStoresTheResult() {
        httpResponse =
                new VideoProviderHttp.Response(
                        200,
                        "{\"title\":\"T\",\"duration\":61,\"allow_embed\":true,\"status\":\"published\"}");

        var result = sourceService.verifySource(7, 5);

        assertTrue(result.getVerified());
        assertEquals(61, result.getDuration_seconds());
        assertEquals(5, result.getSource().getId());
        assertEquals("ACTIVE", result.getSource().getStatus());
        assertEquals(61, result.getSource().getDuration_seconds());
        assertStatus(404, () -> sourceService.verifySource(7, 99));
    }

    @Test
    void verifySourceMarksMissingVideosBroken() {
        httpResponse = new VideoProviderHttp.Response(404, "");

        var result = sourceService.verifySource(7, 5);

        assertFalse(result.getVerified());
        assertEquals("BROKEN", result.getSource().getStatus());
    }

    @Test
    void deleteSourceReturnsTheDeletedRowOrNotFound() {
        assertEquals(5, sourceService.deleteSource(7, 5).getId());
        assertStatus(404, () -> sourceService.deleteSource(7, 99));
    }

    // ----- public playback -----

    @Test
    void updatesAndClearsArtworkThroughTheFileService() {
        String link = "/media/movie/2026-12/00000000-0000-0000-0000-000000000001";
        assertStatus(404, () -> sourceService.updateArtwork(8, 5, new SourceArtwork(link)));
        assertEquals(
                link, sourceService.updateArtwork(7, 5, new SourceArtwork(link)).getImage_url());
        assertNull(sourceService.updateArtwork(7, 5, new SourceArtwork("")).getImage_url());
        assertTrue(retiredArtwork.contains(link + "->null"));
    }

    @Test
    void publicSourcesCarryTheConfiguredPlaybackSettings() {
        var playback = playbackService.publicSources(7);

        assertEquals(500, playback.getConfig().getReadinessTimeoutMs());
        assertEquals(9, playback.getConfig().getMaxRetries());
        assertEquals(DM_EMBED, playback.getSources().getFirst().getEmbed_url());
        assertEquals("UP", playback.getSources().getFirst().getHealth());
    }

    @Test
    void publicSourcesForAMissingMovieAreNotFound() {
        assertStatus(404, () -> playbackService.publicSources(8));
    }

    @Test
    void playbackEventsAreStoredWithoutMutatingSources() {
        playbackService.playbackEvent(event(7L, 5L, "playing", null));
        playbackService.playbackEvent(event(7L, null, "ready", null));
        playbackService.playbackEvent(event(7L, 5L, "error", "timeout"));

        assertTrue(calls.isEmpty());
    }

    @Test
    void invalidPlaybackEventsAreRejected() {
        assertStatus(400, () -> playbackService.playbackEvent(event(null, null, "ready", null)));
        assertStatus(400, () -> playbackService.playbackEvent(event(7L, null, null, null)));
        assertStatus(400, () -> playbackService.playbackEvent(event(7L, null, "exploded", null)));
        assertStatus(
                400, () -> playbackService.playbackEvent(event(7L, null, "error", "Bad Code")));
    }

    @Test
    void anEventForAnUnknownMovieIsNotFound() {
        stored = 0;

        assertStatus(404, () -> playbackService.playbackEvent(event(8L, null, "ready", null)));
    }
}
