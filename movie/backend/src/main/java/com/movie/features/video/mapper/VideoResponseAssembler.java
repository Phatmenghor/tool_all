package com.movie.features.video.mapper;

import static com.movie.shared.constant.VideoConstants.ALLOWED_ORIGINS;
import static com.movie.shared.constant.VideoConstants.DAILYMOTION;
import static com.movie.shared.constant.VideoConstants.PEERTUBE;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.config.VideoIntegrationProperties;
import com.movie.features.video.component.ApprovedOrigins;
import com.movie.features.video.component.SourceVerifier;
import com.movie.features.video.component.SourceVerifier.Verification;
import com.movie.features.video.dto.Parsed;
import com.movie.features.video.dto.response.Capabilities;
import com.movie.features.video.dto.response.PlaybackSource;
import com.movie.features.video.dto.response.ProviderHealthResponse;
import com.movie.features.video.dto.response.ProviderResponse;
import com.movie.features.video.dto.response.SourceResponse;
import com.movie.features.video.dto.response.SourceVerificationResponse;
import com.movie.features.video.dto.response.ValidationResponse;
import com.movie.features.video.service.ProviderUploadService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;

/** Derives playback URLs and provider capabilities before mapping repository results. */
@Component
@Slf4j
@RequiredArgsConstructor
public class VideoResponseAssembler {
    private final VideoMapper mapper;
    private final ObjectMapper json;
    private final ApprovedOrigins origins;
    private final SourceVerifier verifier;
    private final ProviderUploadService uploads;
    private final VideoIntegrationProperties properties;

    public SourceResponse source(Map<String, Object> row) {
        return mapper.source(withEmbed(row));
    }

    public PlaybackSource playbackSource(Map<String, Object> row) {
        return mapper.playbackSource(withEmbed(row));
    }

    public ProviderHealthResponse health(Map<String, Object> row) {
        return mapper.health(row);
    }

    public ProviderResponse provider(Map<String, Object> row) {
        var out = new LinkedHashMap<String, Object>(row);
        String code = (String) row.get("provider_code");

        // The raw JSON configuration is never exposed: only its key count and origins.
        out.remove("configuration");
        try {
            JsonNode config = json.readTree((String) row.get("configuration"));
            if (code.equals(PEERTUBE)) out.put(ALLOWED_ORIGINS, new ArrayList<>(origins.all()));
            out.put("config_keys", config.size());
        } catch (IOException exception) {
            log.warn("Unreadable configuration for provider {}", code);
        }

        var dailymotion = properties.getDailymotion();
        boolean account =
                code.equals(DAILYMOTION)
                        && !dailymotion.getClientId().isBlank()
                        && !dailymotion.getClientSecret().isBlank();
        out.put("account_configured", account);
        out.put("upload_quota", null);

        boolean apiUpload = uploads.configured(code);
        out.put("auto_upload_available", apiUpload);
        if (code.equals(PEERTUBE)) out.put("account_configured", apiUpload);

        String playerEvents =
                switch (code) {
                    case PEERTUBE -> "embed_api";
                    case DAILYMOTION -> "iframe_postmessage_unverified";
                    default -> "none";
                };
        out.put(
                "capabilities",
                new Capabilities(
                        true, true, true, apiUpload, true, playerEvents, code.equals(PEERTUBE)));
        return mapper.provider(out);
    }

    public ValidationResponse validation(Parsed parsed, Verification check) {
        return new ValidationResponse(
                true,
                parsed.getProvider(),
                parsed.getExternalId(),
                verifier.embed(parsed.getProvider(), parsed.getEmbedUrl(), parsed.getExternalId()),
                parsed.getSourceUrl(),
                check.getVerified(),
                check.getMessage(),
                check.getDurationSeconds(),
                check.getTitle());
    }

    public SourceVerificationResponse verification(
            Map<String, Object> updated, Verification check) {
        return new SourceVerificationResponse(
                check.getVerified(),
                check.getMessage(),
                check.getDurationSeconds(),
                check.getTitle(),
                source(updated));
    }

    private Map<String, Object> withEmbed(Map<String, Object> row) {
        var copy = new LinkedHashMap<>(row);
        copy.put(
                "embed_url",
                verifier.embed(
                        (String) row.get("provider"),
                        (String) row.get("embed_url"),
                        (String) row.get("external_video_id")));
        return copy;
    }
}
