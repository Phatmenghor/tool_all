package com.movie.features.video.component;

import static com.movie.shared.component.VideoProviderHttp.remoteFailure;
import static com.movie.shared.constant.VideoConstants.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.movie.config.VideoIntegrationProperties;
import com.movie.exception.ApiException;
import com.movie.features.video.dto.request.UploadRequest;
import com.movie.features.video.dto.response.UploadedVideo;
import com.movie.shared.component.VideoProviderHttp;
import com.movie.shared.component.VideoUrls;

import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;

/** Translates upload requests into the Dailymotion and PeerTube API protocols. */
@Component
public class ProviderUploadClient {
    private final VideoIntegrationProperties.Dailymotion dailymotion;
    private final VideoIntegrationProperties.PeerTube peertube;
    private final VideoProviderHttp http;

    public ProviderUploadClient(VideoIntegrationProperties properties, VideoProviderHttp http) {
        this.dailymotion = properties.getDailymotion();
        this.peertube = properties.getPeertube();
        this.http = http;
    }

    public boolean configured(String provider) {
        return switch (provider) {
            case DAILYMOTION ->
                    !dailymotion.getClientId().isBlank()
                            && !dailymotion.getClientSecret().isBlank()
                            && DAILYMOTION_PROFILE_ID.matcher(dailymotion.getProfileId()).matches();
            case PEERTUBE ->
                    !peertube.getInstanceUrl().isBlank()
                            && !peertube.getUploadToken().isBlank()
                            && peertube.getUploadChannel() > 0;
            default -> false;
        };
    }

    public UploadedVideo upload(UploadRequest request) throws IOException, InterruptedException {
        return switch (request.getProvider()) {
            case DAILYMOTION ->
                    dailymotion(
                            request.getTitle(),
                            request.isPublicAccess(),
                            request.isForKids(),
                            request.getFile());
            case PEERTUBE ->
                    peertube(request.getTitle(), request.isPublicAccess(), request.getFile());
            default -> throw new IllegalArgumentException("Unsupported upload provider");
        };
    }

    private UploadedVideo dailymotion(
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
        return new UploadedVideo(DAILYMOTION, DAILYMOTION_VIDEO_URL + id);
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

    private UploadedVideo peertube(String title, boolean publicAccess, MultipartFile file)
            throws IOException, InterruptedException {
        String origin;
        try {
            origin = VideoUrls.normalizeOrigin(peertube.getInstanceUrl());
        } catch (ApiException invalidConfiguration) {
            throw ApiException.unavailable(invalidConfiguration);
        }
        URI uri = URI.create(origin + PEERTUBE_VIDEO_API + "upload");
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
        return new UploadedVideo(PEERTUBE, origin + PEERTUBE_WATCH_PATH + id);
    }
}
