package com.movie.features.middleware.providers.service.impl;

import static com.movie.features.middleware.providers.component.VideoProviderHttp.remoteFailure;
import static com.movie.shared.constant.VideoConstants.*;

import com.movie.config.VideoIntegrationProperties;
import com.movie.exception.ApiException;
import com.movie.features.middleware.providers.component.DailymotionClient;
import com.movie.features.middleware.providers.component.PeerTubeClient;
import com.movie.features.middleware.providers.component.VideoProviderHttp;
import com.movie.features.middleware.providers.dto.Parsed;
import com.movie.features.middleware.providers.dto.ProviderProbe;
import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.middleware.providers.dto.Verification;
import com.movie.features.middleware.providers.service.VideoProviderIntegration;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.util.Set;

/** Routes provider operations and translates external failures for Movie. */
@Slf4j
@Service
@RequiredArgsConstructor
public class VideoProviderIntegrationImpl implements VideoProviderIntegration {
    private final DailymotionClient dailymotion;
    private final PeerTubeClient peerTube;
    private final VideoProviderHttp http;
    private final VideoIntegrationProperties properties;

    @Override
    public boolean accountConfigured(String provider) {
        return DAILYMOTION.equals(provider)
                ? dailymotion.accountConfigured()
                : uploadConfigured(provider);
    }

    @Override
    public boolean uploadConfigured(String provider) {
        return switch (provider) {
            case DAILYMOTION -> dailymotion.uploadConfigured();
            case PEERTUBE -> peerTube.uploadConfigured();
            default -> false;
        };
    }

    @Override
    public UploadedVideo upload(
            String provider,
            String title,
            boolean publicAccess,
            boolean forKids,
            MultipartFile file) {
        try {
            return switch (provider) {
                case DAILYMOTION -> dailymotion.upload(title, publicAccess, forKids, file);
                case PEERTUBE -> peerTube.upload(title, publicAccess, file);
                default -> throw ApiException.conflict("Upload is unavailable for this provider");
            };
        } catch (IOException | UncheckedIOException exception) {
            log.warn("Provider upload failed: {}", exception.getClass().getSimpleName());
            throw remoteFailure();
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw remoteFailure();
        }
    }

    @Override
    public Verification verify(Parsed source) {
        try {
            return switch (source.getProvider()) {
                case DAILYMOTION -> dailymotion.verify(source.getExternalId());
                case PEERTUBE -> peerTube.verify(source);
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

    @Override
    public String embed(String provider, String stored, String externalId) {
        return DAILYMOTION.equals(provider) ? dailymotion.embed(stored, externalId) : stored;
    }

    @Override
    public ProviderProbe probe(String provider, Set<String> approvedOrigins) {
        try {
            return switch (provider) {
                case DAILYMOTION -> dailymotion.probe();
                case PEERTUBE -> peerTube.probe(approvedOrigins);
                case RUMBLE -> probeRumble();
                default -> new ProviderProbe(false, "unsupported_provider");
            };
        } catch (ApiException exception) {
            log.warn("Provider {} probe blocked ({})", provider, exception.code());
            return new ProviderProbe(false, ProviderProbe.BLOCKED_ADDRESS);
        } catch (IOException exception) {
            log.warn("Provider {} unreachable: {}", provider, exception.getClass().getSimpleName());
            return new ProviderProbe(false, ProviderProbe.UNREACHABLE);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return new ProviderProbe(false, "interrupted");
        }
    }

    private ProviderProbe probeRumble() throws IOException, InterruptedException {
        int status = http.status(URI.create(properties.getRumble().getHomeUrl()), false);
        return ProviderProbe.http(status, status < HttpStatus.INTERNAL_SERVER_ERROR.value());
    }
}
