package com.movie.features.middleware.providers.service;

import com.movie.features.middleware.providers.dto.Parsed;
import com.movie.features.middleware.providers.dto.ProviderProbe;
import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.middleware.providers.dto.Verification;

import org.springframework.web.multipart.MultipartFile;

import java.util.Set;

/** The contract Movie uses to communicate with external video providers. */
public interface VideoProviderIntegration {
    boolean accountConfigured(String provider);

    boolean uploadConfigured(String provider);

    UploadedVideo upload(
            String provider,
            String title,
            boolean publicAccess,
            boolean forKids,
            MultipartFile file);

    Verification verify(Parsed source);

    String embed(String provider, String stored, String externalId);

    ProviderProbe probe(String provider, Set<String> approvedOrigins);
}
