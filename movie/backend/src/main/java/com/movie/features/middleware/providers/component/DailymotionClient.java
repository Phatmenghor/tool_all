package com.movie.features.middleware.providers.component;

import static com.movie.features.middleware.providers.component.VideoProviderHttp.remoteFailure;
import static com.movie.shared.constant.VideoConstants.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.config.VideoIntegrationProperties;
import com.movie.features.middleware.providers.dto.ProviderProbe;
import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.middleware.providers.dto.Verification;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/** Dailymotion API authentication, upload, metadata and player URLs. */
@Component
public class DailymotionClient {
    private final VideoProviderHttp http;
    private final ObjectMapper mapper;
    private final VideoIntegrationProperties.Dailymotion dailymotion;
    private final String playerId;

    public DailymotionClient(
            VideoProviderHttp http, ObjectMapper mapper, VideoIntegrationProperties properties) {
        this.http = http;
        this.mapper = mapper;
        this.dailymotion = properties.getDailymotion();
        String configuredPlayer = dailymotion.getPlayerId();
        this.playerId =
                DAILYMOTION_PLAYER_ID.matcher(configuredPlayer).matches() ? configuredPlayer : "";
    }

    public boolean accountConfigured() {
        return !dailymotion.getClientId().isBlank() && !dailymotion.getClientSecret().isBlank();
    }

    public boolean uploadConfigured() {
        return accountConfigured()
                && DAILYMOTION_PROFILE_ID.matcher(dailymotion.getProfileId()).matches();
    }

    public ProviderProbe probe() throws IOException, InterruptedException {
        int status = http.status(URI.create(dailymotion.getApiUrl() + "/videos?limit=1"), false);
        return ProviderProbe.http(status, status == HttpStatus.OK.value());
    }

    /**
     * Dailymotion's current embeds need a Player ID created in the owner's Dailymotion account;
     * without one the legacy embed URL (which Dailymotion redirects to its player endpoint) is used
     * and may be refused.
     */
    public String embed(String stored, String externalId) {
        if (!playerId.isEmpty()) {
            return dailymotion.getPlayerUrl() + "/" + playerId + ".html?video=" + externalId;
        }
        return stored;
    }

    public Verification verify(String id) throws IOException, InterruptedException {
        var response =
                http.get(
                        URI.create(
                                dailymotion.getApiUrl()
                                        + "/video/"
                                        + id
                                        + "?fields=id,title,duration,allow_embed,status,thumbnail_720_url"),
                        false);
        int status = response.getStatusCode();
        if (status != HttpStatus.OK.value()) {
            return Verification.of(
                    status == HttpStatus.NOT_FOUND.value() ? Boolean.FALSE : null,
                    status == HttpStatus.NOT_FOUND.value()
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
        String thumbnail =
                metadata.hasNonNull("thumbnail_720_url")
                        ? metadata.get("thumbnail_720_url").asText()
                        : null;
        return Verification.fromMetadata(
                embeddable,
                embeddable
                        ? "Video found on Dailymotion"
                        : "Video exists but is not published or embedding is disabled",
                metadata,
                "title",
                thumbnail);
    }

    public UploadedVideo upload(
            String title, boolean publicAccess, boolean forKids, MultipartFile file)
            throws IOException, InterruptedException {
        String token = dailymotionToken();
        String url = uploadDailymotionFile(file, token);
        var data =
                Map.of(
                        "title",
                        title,
                        "visibility",
                        publicAccess ? "public" : "private",
                        "is_for_kids",
                        forKids,
                        "source",
                        Map.of("file_url", url));
        URI uri =
                URI.create(
                        dailymotion.getApiUrl()
                                + "/v2/profiles/"
                                + dailymotion.getProfileId()
                                + "/videos");
        JsonNode result = http.postJson(uri, token, data);
        String id = http.required(result, result.has("video_id") ? "video_id" : "id");
        if (!DAILYMOTION_ID.matcher(id).matches()) throw remoteFailure();
        String embedUrl = embed("https://www.dailymotion.com/embed/video/" + id, id);
        return new UploadedVideo(DAILYMOTION, DAILYMOTION_VIDEO_URL + id, embedUrl, id);
    }

    private String dailymotionToken() throws IOException, InterruptedException {
        String credentials =
                "grant_type=client_credentials&scope=video.manage&client_id="
                        + URLEncoder.encode(dailymotion.getClientId(), StandardCharsets.UTF_8)
                        + "&client_secret="
                        + URLEncoder.encode(dailymotion.getClientSecret(), StandardCharsets.UTF_8);
        var result = http.postForm(URI.create(dailymotion.getOauthUrl()), credentials);
        return http.required(result, "access_token");
    }

    private String uploadDailymotionFile(MultipartFile file, String token)
            throws IOException, InterruptedException {
        var session =
                http.post(URI.create(dailymotion.getApiUrl() + "/v2/files/upload_sessions"), token);
        var destination = http.dailymotionUploadUri(http.required(session, "upload_url"));
        var result =
                http.sendExternalUpload(http.multipart(destination, Map.of(), "file", file, null));
        return http.dailymotionUploadUri(http.required(result, "url")).toString();
    }
}
