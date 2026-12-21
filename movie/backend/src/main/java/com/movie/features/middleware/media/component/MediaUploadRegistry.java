package com.movie.features.middleware.media.component;

import com.movie.exception.ApiException;
import com.movie.features.middleware.media.dto.response.UploadResponse;
import com.movie.features.middleware.media.repository.MediaAssetRepository;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

/** Records successful uploads in one database transaction after Resource Storage responds. */
@Component
@RequiredArgsConstructor
public class MediaUploadRegistry {
    private final MediaAssetRepository assets;

    @Transactional
    public void record(UploadResponse result, MultipartFile file, long uploaderId) {
        var links = new LinkedHashMap<String, String>();
        if (result.getUrl() != null) links.put("url", result.getUrl());
        if (result.getUrls() != null) links.putAll(result.getUrls());
        if (links.isEmpty() || file == null) throw ApiException.unavailable(null);

        // Validate every variant before writing. Ordering by UUID gives concurrent uploads
        // that share assets the same lock order.
        var byAsset = new TreeMap<UUID, Map<String, String>>();
        try {
            links.forEach(
                    (variant, url) -> {
                        var id = MediaAssetPath.reference(url).getId();
                        byAsset.computeIfAbsent(id, ignored -> new LinkedHashMap<>())
                                .put(variant, url);
                    });
        } catch (ApiException | IllegalArgumentException | NullPointerException invalid) {
            throw ApiException.unavailable(invalid);
        }

        var now = Instant.now();
        byAsset.forEach(
                (id, urls) -> {
                    boolean created = assets.insertIfMissing(id) == 1;
                    var asset = assets.findForUpdate(id).orElseThrow();
                    if (asset.isDeleted()) throw ApiException.unavailable(null);
                    asset.recordUpload(
                            created ? uploaderId : null,
                            file.getOriginalFilename(),
                            file.getContentType(),
                            file.getSize(),
                            urls,
                            now);
                });
    }
}
