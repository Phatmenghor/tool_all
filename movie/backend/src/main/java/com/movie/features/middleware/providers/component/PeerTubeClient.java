package com.movie.features.middleware.providers.component;

import static com.movie.features.middleware.providers.component.VideoProviderHttp.remoteFailure;
import static com.movie.shared.constant.VideoConstants.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.config.VideoIntegrationProperties;
import com.movie.exception.ApiException;
import com.movie.features.middleware.providers.dto.Parsed;
import com.movie.features.middleware.providers.dto.ProviderProbe;
import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.middleware.providers.dto.Verification;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** PeerTube operations through the configured external-provider transport. */
@Component
public class PeerTubeClient {
    private final VideoProviderHttp http;
    private final ObjectMapper mapper;
    private final VideoIntegrationProperties.PeerTube peertube;

    public PeerTubeClient(
            VideoProviderHttp http, ObjectMapper mapper, VideoIntegrationProperties properties) {
        this.http = http;
        this.mapper = mapper;
        this.peertube = properties.getPeertube();
    }

    public boolean uploadConfigured() {
        return !peertube.getInstanceUrl().isBlank()
                && !peertube.getUploadToken().isBlank()
                && peertube.getUploadChannel() > 0;
    }

    public ProviderProbe probe(Set<String> approved) throws InterruptedException {
        if (approved.isEmpty())
            return new ProviderProbe(false, ProviderProbe.NO_INSTANCE_CONFIGURED);

        ProviderProbe last = new ProviderProbe(false, ProviderProbe.UNREACHABLE);
        for (String origin : approved) {
            try {
                int status = http.status(URI.create(origin + "/api/v1/config"), true);
                last = ProviderProbe.http(status, status == HttpStatus.OK.value());
                if (last.isUp()) return last;
            } catch (IOException unavailable) {
                last = new ProviderProbe(false, ProviderProbe.UNREACHABLE);
            } catch (ApiException blocked) {
                last = new ProviderProbe(false, ProviderProbe.BLOCKED_ADDRESS);
            }
        }
        return last;
    }

    public Verification verify(Parsed parsed) throws IOException, InterruptedException {
        String embed = parsed.getEmbedUrl();
        String origin = embed.substring(0, embed.indexOf(PEERTUBE_EMBED_PATH));
        var response =
                http.get(URI.create(origin + "/api/v1/videos/" + parsed.getExternalId()), true);
        if (response.getStatusCode() != HttpStatus.OK.value()) {
            return Verification.of(
                    response.getStatusCode() == HttpStatus.NOT_FOUND.value() ? Boolean.FALSE : null,
                    "PeerTube instance returned HTTP " + response.getStatusCode());
        }
        JsonNode metadata = mapper.readTree(response.getBody());
        if (metadata == null
                || !metadata.isObject()
                || !(parsed.getExternalId().equalsIgnoreCase(metadata.path("uuid").asText())
                        || parsed.getExternalId().equals(metadata.path("shortUUID").asText()))) {
            return Verification.of(null, "PeerTube returned incomplete video metadata");
        }
        String thumbnail = thumbnailUrl(origin, metadata);
        return Verification.fromMetadata(
                true, "Video found on the PeerTube instance", metadata, "name", thumbnail);
    }

    private static String thumbnailUrl(String origin, JsonNode metadata) {
        String path =
                metadata.hasNonNull("previewPath")
                        ? metadata.get("previewPath").asText()
                        : metadata.hasNonNull("thumbnailPath")
                                ? metadata.get("thumbnailPath").asText()
                                : null;
        if (path == null || path.isBlank()) return null;
        return path.startsWith("/") ? origin + path : null;
    }

    public UploadedVideo upload(String title, boolean publicAccess, MultipartFile file)
            throws IOException, InterruptedException {
        String origin;
        try {
            origin = VideoUrls.normalizeOrigin(peertube.getInstanceUrl());
        } catch (ApiException invalidConfiguration) {
            throw ApiException.unavailable(invalidConfiguration);
        }
        URI uri = URI.create(origin + "/api/v1/videos/upload");
        var upload =
                http.multipart(
                        uri,
                        Map.of(
                                "name",
                                title,
                                "channelId",
                                String.valueOf(peertube.getUploadChannel()),
                                "privacy",
                                publicAccess ? "1" : "3",
                                "waitTranscoding",
                                "true"),
                        "videofile",
                        file,
                        peertube.getUploadToken());
        JsonNode result = http.sendExternalUpload(upload);
        String id = http.required(result.path("video"), "uuid");
        try {
            id = UUID.fromString(id).toString();
        } catch (IllegalArgumentException exception) {
            throw remoteFailure();
        }
        return new UploadedVideo(
                PEERTUBE, origin + PEERTUBE_WATCH_PATH + id, origin + PEERTUBE_EMBED_PATH + id, id);
    }
}
