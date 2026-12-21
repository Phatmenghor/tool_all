package com.movie.features.video.component;

import static com.movie.shared.constant.VideoConstants.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.config.VideoIntegrationProperties;
import com.movie.features.video.dto.Parsed;
import com.movie.shared.component.VideoProviderHttp;

import lombok.Value;
import lombok.extern.slf4j.Slf4j;

import org.springframework.stereotype.Component;
import com.movie.exception.ApiException;

import java.io.IOException;
import java.net.URI;

/** Best-effort check of a video source against the provider's public metadata, and embed URLs. */
@Slf4j
@Component
public class SourceVerifier {
    private static final int HTTP_OK = 200;
    private static final int HTTP_NOT_FOUND = 404;

    private final VideoProviderHttp http;
    private final ObjectMapper mapper;
    private final VideoIntegrationProperties.Dailymotion dailymotion;
    private final String playerId;

    /** Keeps the Dailymotion player id only when it has the expected shape. */
    public SourceVerifier(
            VideoProviderHttp http, ObjectMapper mapper, VideoIntegrationProperties properties) {
        this.http = http;
        this.mapper = mapper;
        this.dailymotion = properties.getDailymotion();
        this.playerId =
                DAILYMOTION_PLAYER_ID.matcher(dailymotion.getPlayerId()).matches()
                        ? dailymotion.getPlayerId()
                        : "";
    }

    /** Outcome of a check; {@code verified} is null when it could not be decided. */
    @Value
    public static class Verification {
        Boolean verified;
        String message;
        Integer durationSeconds;
        String title;

        /** A result without metadata. */
        public static Verification of(Boolean verified, String message) {
            return new Verification(verified, message, null, null);
        }

        static Verification fromMetadata(
                Boolean verified, String message, JsonNode metadata, String titleField) {
            return new Verification(
                    verified,
                    message,
                    metadata.hasNonNull("duration") ? metadata.get("duration").asInt() : null,
                    metadata.hasNonNull(titleField) ? metadata.get(titleField).asText() : null);
        }
    }

    /** Checks the source remotely; provider failures become an undecided result. */
    public Verification check(Parsed parsed) {
        try {
            return switch (parsed.getProvider()) {
                case DAILYMOTION -> checkDailymotion(parsed.getExternalId());
                case PEERTUBE -> checkPeerTube(parsed);
                default ->
                        Verification.of(
                                null,
                                "Rumble has no verified public metadata API; check the preview"
                                        + " manually");
            };
        } catch (IOException | ApiException exception) {
            log.warn("Source verification failed: {}", exception.getClass().getSimpleName());
            return Verification.of(null, "Provider could not be reached for verification");
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return Verification.of(null, "Verification interrupted");
        }
    }

    /**
     * Dailymotion's current embeds need a Player ID created in the owner's Dailymotion account;
     * without one the legacy embed URL (which Dailymotion redirects to its player endpoint) is used
     * and may be refused.
     */
    public String embed(String provider, String stored, String externalId) {
        if (DAILYMOTION.equals(provider) && !playerId.isEmpty()) {
            return dailymotion.getPlayerUrl() + "/" + playerId + ".html?video=" + externalId;
        }
        return stored;
    }

    private Verification checkDailymotion(String id) throws IOException, InterruptedException {
        var response =
                http.get(
                        URI.create(
                                dailymotion.getApiUrl()
                                        + "/video/"
                                        + id
                                        + "?fields=id,title,duration,allow_embed,status"),
                        false);
        int status = response.getStatusCode();
        if (status != HTTP_OK) {
            return Verification.of(
                    status == HTTP_NOT_FOUND ? Boolean.FALSE : null,
                    status == HTTP_NOT_FOUND
                            ? "Dailymotion reports this video does not exist"
                            : "Dailymotion returned HTTP " + status);
        }

        JsonNode metadata = mapper.readTree(response.getBody());
        if (metadata == null
                || !metadata.isObject()
                || !metadata.path("allow_embed").isBoolean()
                || !metadata.path("status").isTextual()) {
            return Verification.of(null, "Dailymotion returned incomplete video metadata");
        }
        boolean embeddable =
                metadata.path("allow_embed").asBoolean(false)
                        && "published".equals(metadata.path("status").asText());
        return Verification.fromMetadata(
                embeddable,
                embeddable
                        ? "Video found on Dailymotion"
                        : "Video exists but is not published or embedding is disabled",
                metadata,
                "title");
    }

    private Verification checkPeerTube(Parsed parsed) throws IOException, InterruptedException {
        String embed = parsed.getEmbedUrl();
        String origin = embed.substring(0, embed.indexOf(PEERTUBE_EMBED_PATH));
        var response =
                http.get(URI.create(origin + PEERTUBE_VIDEO_API + parsed.getExternalId()), true);
        if (response.getStatusCode() != HTTP_OK) {
            return Verification.of(
                    response.getStatusCode() == HTTP_NOT_FOUND ? Boolean.FALSE : null,
                    "PeerTube instance returned HTTP " + response.getStatusCode());
        }
        JsonNode metadata = mapper.readTree(response.getBody());
        if (metadata == null
                || !metadata.isObject()
                || !(parsed.getExternalId().equalsIgnoreCase(metadata.path("uuid").asText())
                        || parsed.getExternalId().equals(metadata.path("shortUUID").asText()))) {
            return Verification.of(null, "PeerTube returned incomplete video metadata");
        }
        return Verification.fromMetadata(
                true, "Video found on the PeerTube instance", metadata, "name");
    }
}
